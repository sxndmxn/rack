// `rack refresh`: every step after setup, in order, with one short line per step.
// The full output of each step goes to data/refresh.log, so a person or an agent reads only what matters.

import { spawn } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { DATA, PUBLIC } from "./commands.ts"
import { print } from "./out.ts"

const RACK = resolve(import.meta.dirname, "bin/rack.ts")
const LOG = resolve(DATA, "refresh.log")

const STEPS: { args: string[]; what: string }[] = [
  { args: ["orders"], what: "Read your SSENSE orders" },
  { args: ["catalog", "import", "orders", "--write"], what: "Write your wardrobe notes" },
  { args: ["catalog", "build"], what: "Copy your wardrobe to Rack" },
  { args: ["wishlist"], what: "Read your wishlist" },
  { args: ["brands"], what: "Score SSENSE designers" },
  { args: ["scan"], what: "Read this season's pieces" },
  { args: ["rank"], what: "Rank pieces in your size" },
]

const run = (args: string[]) =>
  new Promise<number>((done) => {
    const child = spawn(process.execPath, [RACK, ...args], { stdio: ["ignore", "pipe", "pipe"] })
    child.stdout.on("data", (d: Buffer) => appendFileSync(LOG, d))
    child.stderr.on("data", (d: Buffer) => appendFileSync(LOG, d))
    child.once("error", (error) => {
      appendFileSync(LOG, `${error.message}\n`)
      done(1)
    })
    child.on("close", (code) => done(code ?? 1))
  })

const count = (file: string, key: string): number | null => {
  if (!existsSync(file)) return null
  const value = (JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>)[key]
  return Array.isArray(value) ? value.length : null
}

async function refresh() {
  mkdirSync(DATA, { recursive: true })
  writeFileSync(LOG, `rack refresh ${new Date().toISOString()}\n`)
  print(`Refreshing Rack. The first run takes a while. Full output: ${LOG}`)
  for (const [i, step] of STEPS.entries()) {
    const start = Date.now()
    appendFileSync(LOG, `\n== rack ${step.args.join(" ")}\n`)
    const code = await run(step.args)
    const secs = Math.round((Date.now() - start) / 1000)
    if (code !== 0) {
      const tail = readFileSync(LOG, "utf8").trimEnd().split("\n").slice(-15).join("\n")
      print(
        `${i + 1}/${STEPS.length} ${step.what}: failed after ${secs} s.\n\n${tail}\n\nFix the problem above, then run: just rack refresh`,
      )
      process.exitCode = 1
      return
    }
    print(`${i + 1}/${STEPS.length} ${step.what}: done in ${secs} s.`)
  }
  const pieces = count(resolve(PUBLIC, "wardrobe.json"), "pieces")
  const ranked = count(resolve(PUBLIC, "foryou.json"), "items")
  const scored = count(resolve(PUBLIC, "brands.json"), "brands")
  print(
    `Rack is ready: ${pieces ?? 0} pieces in your wardrobe, ${scored ?? 0} brands scored, ${ranked ?? 0} pieces in For you. Run: just dev`,
  )
}

export { refresh }
