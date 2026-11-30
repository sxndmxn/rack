import { execFile } from "node:child_process"
import type { IncomingMessage, ServerResponse } from "node:http"
import { resolve } from "node:path"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

// The block list API, on the dev server only (`just dev`): GET /api/block reads the list, POST changes it.
// It runs the rack CLI, so the page and the terminal change the same profile.json through the same code.
// A static build has no API, and Rack then hides every block control.
const CLI = resolve(import.meta.dirname, "../../packages/recommender/src/bin/rack.ts")
const ACTIONS = new Set(["add", "remove"])
const FIELDS = new Set(["designer", "origin", "color"])
// Slugs, country names and color names: letters, digits, spaces and a few marks. No option can start with "-".
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} .&'’-]{0,59}$/u
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"])

type Run = { ok: boolean; out: string; err: string }

const rack = (args: string[]) =>
  new Promise<Run>((done) => {
    execFile("node", [CLI, "block", ...args, "--json"], { timeout: 120_000 }, (error, out, err) =>
      done({ ok: !error, out, err }),
    )
  })

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  res.end(JSON.stringify(body))
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    let body = ""
    req.on("data", (chunk: Buffer) => {
      body += chunk.toString("utf8")
      if (body.length > 2048) req.destroy(new Error("Body too large"))
    })
    req.on("end", () => done(body))
    req.on("error", fail)
  })
}

// The last stdout line is the list as JSON. Lines before it are what the change did.
function reply(res: ServerResponse, run: Run) {
  if (!run.ok) {
    const line =
      run.err
        .trim()
        .split("\n")
        .find((l) => l.startsWith("rack block: ")) ?? "The block command failed."
    send(res, 400, { error: line.replace(/^rack block: /, "") })
    return
  }
  const lines = run.out.trim().split("\n")
  send(res, 200, { list: JSON.parse(lines.at(-1) ?? "{}"), messages: lines.slice(0, -1) })
}

function blockApi(): Plugin {
  // One change at a time: each one reads and rewrites profile.json.
  let queue: Promise<unknown> = Promise.resolve()
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin
    if (!LOOPBACK.has(req.socket.remoteAddress ?? "") || (origin && origin !== `http://${req.headers.host}`)) {
      send(res, 403, { error: "Only this computer can change the block list." })
      return
    }
    if (req.method === "GET") {
      reply(res, await rack([]))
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
    let body: { action?: unknown; what?: unknown; name?: unknown }
    try {
      body = JSON.parse(await readBody(req)) as typeof body
    } catch {
      send(res, 400, { error: "The request is not JSON." })
      return
    }
    const { action, what, name } = body
    if (
      typeof action !== "string" ||
      typeof what !== "string" ||
      typeof name !== "string" ||
      !ACTIONS.has(action) ||
      !FIELDS.has(what) ||
      !NAME.test(name)
    ) {
      send(res, 400, { error: "Send an action (add or remove), what (designer, origin or color) and a name." })
      return
    }
    const run = queue.then(() => rack([action, what, name]))
    queue = run.catch(() => undefined)
    reply(res, await run)
  }
  return {
    name: "rack-block-api",
    configureServer(server) {
      server.middlewares.use("/api/block", (req, res) => {
        handle(req, res).catch((error: unknown) => send(res, 500, { error: String(error) }))
      })
    },
  }
}

export default defineConfig({ plugins: [react(), blockApi()] })
