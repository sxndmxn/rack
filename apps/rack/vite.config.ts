import { execFile } from "node:child_process"
import type { IncomingMessage, ServerResponse } from "node:http"
import { resolve } from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

// Rack's API, on the dev server only (`just dev`). GET reads, POST changes:
//   /api/block   the block list: { action: add|remove, what: designer|origin|color, name }
//   /api/chart   the birth chart: { placement, sign } (sign "none" clears the placement)
// Each request runs the rack CLI, so the page and the terminal change the same profile.json through the same code.
// A static build has no API, and Rack then hides the controls that change things.
const CLI = resolve(import.meta.dirname, "../../packages/recommender/src/bin/rack.ts")
// Slugs, country names, color names, placements and signs. No value can start with "-", so none reads as an option.
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} .,&()'’-]{0,59}$/u
const WORD = /^[a-z]{2,12}$/
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"])
// Vite also refuses other Host names; this keeps the API safe if that setting ever changes.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])

type Body = Record<string, unknown>
type Route = { command: string; args: (body: Body) => string[] | null; usage: string }

const ROUTES: Record<string, Route> = {
  "/api/block": {
    command: "block",
    usage: "Send an action (add or remove), what (designer, origin or color) and a name.",
    args: ({ action, what, name }) =>
      typeof action === "string" &&
      typeof what === "string" &&
      typeof name === "string" &&
      ["add", "remove"].includes(action) &&
      ["designer", "origin", "color"].includes(what) &&
      NAME.test(name)
        ? [action, what, name]
        : null,
  },
  "/api/chart": {
    command: "chart",
    usage: "Send a placement and a sign, or the sign none.",
    args: ({ placement, sign }) =>
      typeof placement === "string" && typeof sign === "string" && WORD.test(placement) && WORD.test(sign)
        ? sign === "none"
          ? ["clear", placement]
          : ["set", placement, sign]
        : null,
  },
}

type Run = { ok: boolean; out: string; err: string }

const rack = (command: string, args: string[]) =>
  new Promise<Run>((done) => {
    execFile("node", [CLI, command, ...args, "--json"], { timeout: 120_000 }, (error, out, err) =>
      done({ ok: !error, out, err }),
    )
  })

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  res.end(JSON.stringify(body))
}

class BodyTooLarge extends Error {}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on("data", (chunk: Buffer) => {
      size += chunk.length
      if (size > 2048) fail(new BodyTooLarge())
      else chunks.push(chunk)
    })
    req.on("end", () => done(Buffer.concat(chunks).toString("utf8")))
    req.on("error", fail)
  })
}

// The last stdout line is the state as JSON. Lines before it are what the change did.
function reply(res: ServerResponse, command: string, run: Run) {
  if (!run.ok) {
    const prefix = `rack ${command}: `
    const line =
      run.err
        .trim()
        .split("\n")
        .find((l) => l.startsWith(prefix)) ?? `The ${command} command failed.`
    send(res, 400, { error: line.replace(prefix, "").split("\n")[0] })
    return
  }
  const lines = run.out.trim().split("\n")
  const last = lines.at(-1)
  if (!last) {
    send(res, 502, { error: `The ${command} command returned no data.` })
    return
  }
  try {
    const list: unknown = JSON.parse(last)
    send(res, 200, { list, messages: lines.slice(0, -1) })
  } catch {
    send(res, 502, { error: `The ${command} command returned invalid JSON.` })
  }
}

function rackApi(): Plugin {
  // One change at a time: each one reads and rewrites profile.json.
  let queue: Promise<unknown> = Promise.resolve()
  const queued = (command: string, args: string[]) => {
    const run = queue.then(() => rack(command, args))
    queue = run.catch(() => undefined)
    return run
  }
  const handle = async (route: Route, req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin
    const host = req.headers.host ?? ""
    if (
      !LOOPBACK.has(req.socket.remoteAddress ?? "") ||
      !LOCAL_HOSTS.has(host.replace(/:\d+$/, "")) ||
      (origin && origin !== `http://${host}`)
    ) {
      send(res, 403, { error: "Only this computer can change Rack." })
      return
    }
    if (req.method === "GET") {
      reply(res, route.command, await queued(route.command, []))
      return
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." })
      return
    }
    if (!req.headers["content-type"]?.startsWith("application/json")) {
      send(res, 415, { error: "Send JSON." })
      return
    }
    let body: Body
    try {
      body = JSON.parse(await readBody(req)) as Body
    } catch (error) {
      if (error instanceof BodyTooLarge) send(res, 413, { error: "The request exceeds 2048 bytes." })
      else send(res, 400, { error: "The request is not JSON." })
      return
    }
    const args = body && typeof body === "object" ? route.args(body) : null
    if (!args) {
      send(res, 400, { error: route.usage })
      return
    }
    reply(res, route.command, await queued(route.command, args))
  }
  return {
    name: "rack-api",
    configureServer(server) {
      for (const [path, route] of Object.entries(ROUTES)) {
        server.middlewares.use(path, (req, res) => {
          handle(route, req, res).catch((error: unknown) => send(res, 500, { error: String(error) }))
        })
      }
    },
  }
}

export default defineConfig({ plugins: [react(), rackApi()] })
