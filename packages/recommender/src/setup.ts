// `rack setup`: asks a few questions and writes profile.json, so nobody edits JSON by hand.
// `rack pick add|remove|clear`: edits apps/rack/picks.json the same way.
// Both read SSENSE through the signed-in browser (see cdp.ts), and only read.

import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createInterface } from "node:readline"
import { kind } from "./classify.ts"
import { bestFit, elasticWaist, labels } from "./fit.ts"
import { type Profile, type Gender, loadProfile, METRICS, type Measures, PROFILE, root } from "./profile.ts"
import { pull, readPicks, writePicks, type Ref } from "./pull.ts"
import { type Facts, findDesigner, inPage, pathOf, readDesigners, readFacts, type SizeRow } from "./ssense.ts"
import { save as saveJson } from "./json.ts"
import { print } from "./out.ts"

const departmentOf = (url: string): Gender | null =>
  (url.match(/\/en-[a-z]+\/(men|women)\//)?.[1] as Gender | undefined) ?? null

async function product(url: string, fallback: Gender): Promise<Facts & { path: string; gender: Gender }> {
  const path = pathOf(url.split(/[?#]/)[0] ?? url)
  if (!/\/\d+$/.test(path)) throw new Error(`"${url}" is not an SSENSE product link.`)
  const gender = departmentOf(url) ?? fallback
  const facts = (await inPage<Record<string, Facts>>(readFacts, [path], gender))[path]
  if (!facts || facts.error)
    throw new Error(`Could not read ${url}: ${facts?.error ?? "no answer"}. Is the product still on SSENSE?`)
  return { ...facts, path, gender }
}

// The seasons to scan, as SSENSE product-code prefixes: the current season and the next one.
function seasonsFor(date: Date): string[] {
  const yy = date.getFullYear() % 100
  return date.getMonth() >= 6 ? [`${yy}2`, `${yy + 1}1`] : [`${yy}1`, `${yy}2`]
}

const exact = (label: string) =>
  `^${label
    .trim()
    .toUpperCase()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`
const list = (answer: string) =>
  answer
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

// Answers come from flags first (an agent runs setup once with all of them), then from typed lines.
// Lines are queued as they arrive, so an answer typed or piped early is never lost while setup reads SSENSE.
function prompter(flags: Record<string, string>) {
  const rl = createInterface({ input: process.stdin, terminal: false })
  const queue: string[] = []
  const waiting: ((line: string | null) => void)[] = []
  let closed = false
  rl.on("line", (line) => (waiting.length ? waiting.shift()?.(line) : queue.push(line)))
  rl.on("close", () => {
    closed = true
    for (const answer of waiting.splice(0)) answer(null)
  })
  const next = () =>
    queue.length
      ? Promise.resolve(queue.shift() ?? null)
      : closed
        ? Promise.resolve(null)
        : new Promise<string | null>((answer) => {
            waiting.push(answer)
          })
  // With --gender given, setup is in flag mode: it never waits for input, and a missing flag takes its default.
  const flagMode = flags.gender !== undefined
  const ask = async (question: string, fallback = "", flag?: string): Promise<string> => {
    if (flag && flags[flag] !== undefined) return flags[flag] ?? fallback
    if (flagMode) return fallback
    process.stdout.write(fallback ? `${question} [${fallback}] ` : `${question} `)
    const line = await next()
    if (line === null)
      throw new Error("setup ran out of answers. Run it in a terminal, or pass the answers as flags: just rack help")
    return line.trim() || fallback
  }
  return { ask, flagMode, close: () => rl.close() }
}

const parseFlags = (args: string[]) => {
  const flags: Record<string, string> = {}
  for (let i = 0; i < args.length; i++) {
    const a = args[i] ?? ""
    if (!a.startsWith("--")) throw new Error(`Unexpected "${a}". Flags look like --gender women`)
    const value = args[i + 1]
    if (value === undefined || value.startsWith("--")) flags[a.slice(2)] = "yes"
    else {
      flags[a.slice(2)] = value
      i++
    }
  }
  return flags
}

// "waist=36, rise=28" → { waist: 36, rise: 28 }
const cmOf = (text: string, metrics: readonly string[]): Measures => {
  const out: Measures = {}
  for (const part of list(text)) {
    const [k, v] = part.split("=").map((x) => x.trim())
    const key = (k ?? "").replace(/\s+/g, "_")
    if (!metrics.includes(key) || !Number.isFinite(Number(v)) || !(Number(v) > 0))
      throw new Error(`"${part}" is not a measurement. Use ${metrics.map((m) => `${m}=<cm>`).join(", ")}`)
    out[key as keyof Measures] = Number(v)
  }
  return out
}

async function setup(args: string[] = []) {
  const flags = parseFlags(args)
  const { ask, flagMode, close } = prompter(flags)
  try {
    print(flagMode ? "Rack setup." : "Rack setup. Press Enter to accept the value in [brackets].\n")
    if (
      existsSync(PROFILE) &&
      !/^y/i.test(await ask("profile.json already exists. Replace it? (y/n)", flagMode ? "n" : "n", "replace"))
    ) {
      print("profile.json already exists. Nothing changed. To replace it, add --replace.")
      return
    }
    const example = JSON.parse(readFileSync(resolve(root, "profile.example.json"), "utf8")) as Record<string, unknown>

    let gender = (await ask("Do you shop SSENSE women's or men's? (women/men)", "", "gender")).toLowerCase()
    while (gender !== "women" && gender !== "men") {
      if (flagMode) throw new Error(`--gender must be women or men, not "${gender}".`)
      gender = (await ask("Please type women or men:")).toLowerCase()
    }
    const department = gender as Gender
    const vault = await ask("Folder for your wardrobe notes:", "~/rack-wardrobe", "vault")

    const garment: Record<string, Measures & { tolerance: number }> = {}
    const refs: Record<string, Ref> = {}
    const sizes: Record<string, string[]> = {}
    const bestFitOf = async (
      key: "bottom" | "tee",
      flag: "pants" | "top",
      what: string,
      metrics: (typeof METRICS)[number][],
    ) => {
      const refKey = key === "bottom" ? "bottoms" : "tops"
      if (flags[`${flag}-cm`]) {
        garment[key] = { ...cmOf(flags[`${flag}-cm`] ?? "", metrics), tolerance: 2 }
        print(`Your best-fitting ${what}: ${flags[`${flag}-cm`]}.`)
        return
      }
      if (!flagMode) print(`\nYour best-fitting ${what}.`)
      for (;;) {
        const url = await ask("Paste its SSENSE link, or press Enter to type its measurements instead:", "", flag)
        if (!url) break
        try {
          const facts = await product(url, department)
          const all = facts.sizes ?? []
          const measured = all.filter((r) => Object.keys(r.m).length)
          if (!measured.length)
            throw new Error("SSENSE lists no measurements for this piece. Use another piece, or type its measurements.")
          const wanted = flags[`${flag}-size`]
          let row = wanted ? all.find((r) => r.size.toLowerCase() === wanted.toLowerCase()) : undefined
          if (wanted && !row)
            throw new Error(`This piece has no size "${wanted}". Sizes: ${all.map((r) => r.size).join(", ")}`)
          if (!row) {
            if (flagMode) throw new Error(`Add --${flag}-size. Sizes: ${all.map((r) => r.size).join(", ")}`)
            all.forEach((r, i) => print(`  ${i + 1}. ${r.size}`))
            row = all[Number(await ask(`Which size do you own? (1-${all.length})`)) - 1]
            if (!row) continue
          }
          // SSENSE measures only some sizes, often the ones in stock. A size without measurements is estimated
          // from the nearest measured sizes on both sides, in the order SSENSE lists them.
          let estimated = false
          if (!Object.keys(row.m).length) {
            const at = all.indexOf(row)
            const below = [...measured].reverse().find((r) => all.indexOf(r) < at)
            const above = measured.find((r) => all.indexOf(r) > at)
            if (!below || !above) {
              throw new Error(
                `SSENSE has no measurements for ${row.size} or for sizes on both sides of it (measured: ${measured.map((r) => r.size).join(", ")}). Use another piece, or type the measurements${flagMode ? ` with --${flag}-cm` : ""}.`,
              )
            }
            const t = (at - all.indexOf(below)) / (all.indexOf(above) - all.indexOf(below))
            const m: Measures = {}
            for (const k of metrics) {
              const a = below.m[k]
              const b = above.m[k]
              if (a !== undefined && b !== undefined) m[k] = Math.round((a + (b - a) * t) * 10) / 10
            }
            row = { ...row, m }
            estimated = true
          }
          const chosen = row
          garment[key] = {
            ...Object.fromEntries(
              metrics.filter((m) => chosen.m[m] !== undefined).map((m) => [m, Math.round(chosen.m[m] ?? 0)]),
            ),
            tolerance: 2,
          }
          sizes[key] = [exact(chosen.size)]
          refs[refKey] = {
            label: `${facts.name ?? "Best fit"} ${chosen.size}`,
            path: facts.path,
            gender: facts.gender,
            size: chosen.size,
            source: estimated
              ? "Your best fit, estimated from the sizes around yours on SSENSE."
              : "Your best fit, from its SSENSE size chart.",
            sections: key === "bottom" ? ["bottoms"] : ["tops", "outerwear"],
            compare: metrics,
          }
          const saved = Object.entries(garment[key]).filter(([m]) => m !== "tolerance")
          print(
            `Your best-fitting ${what}: ${facts.brand} ${facts.name}, ${chosen.size}: ${saved.map(([m, cm]) => `${m.replace("_", " ")} ${cm} cm`).join(", ")}${estimated ? " (estimated from the sizes around it)" : ""}.`,
          )
          return
        } catch (error) {
          if (flagMode) throw error
          print(`  ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      if (flagMode) return
      print("Lay it flat and measure it in cm. Press Enter to skip a measurement.")
      const typed: Measures = {}
      for (const m of metrics) {
        const cm = Number(await ask(`  ${m.replace("_", " ")} (cm):`))
        if (Number.isFinite(cm) && cm > 0) typed[m] = cm
      }
      if (Object.keys(typed).length) garment[key] = { ...typed, tolerance: 2 }
    }
    await bestFitOf("bottom", "pants", "pants", ["waist", "rise", "inseam", "leg_opening"])
    await bestFitOf("tee", "top", "top", ["chest", "shoulder", "length"])

    if (!flagMode)
      print("\nYour sizes, written as SSENSE shows them on product pages, comma separated. Example: S, FR 36, IT 40.")
    const shown = (k: string) => (sizes[k] ?? []).map((re) => re.slice(1, -1).replace(/\\/g, "")).join(", ")
    const askSizes = async (k: string, label: string, fallback: string, flag: string) => {
      const answer = list(await ask(`  ${label}:`, fallback, flag))
      if (answer.length) sizes[k] = answer.map(exact)
    }
    const topSize = shown("tee")
    await askSizes("bottom", "Pants, jeans, skirts and shorts", shown("bottom"), "pants-sizes")
    await askSizes("tee", "T-shirts and tops", topSize, "top-sizes")
    await askSizes("shirt", "Shirts and blouses", topSize, "top-sizes")
    await askSizes("knit", "Knits and sweaters", topSize, "top-sizes")
    await askSizes("outer", "Jackets and coats", topSize, "top-sizes")
    await askSizes("shoe", "Shoes", "", "shoes")

    if (!flagMode) print("\nDesigners you love, comma separated. Rack always scans them. Press Enter to skip.")
    const loved = list(await ask("  Designers:", "", "designers"))
    const include: string[] = []
    if (loved.length) {
      const { designers } = await inPage<{ designers: { name: string; slug: string }[] }>(readDesigners, department)
      for (const name of loved) {
        const hit = findDesigner(designers, name)
        if (hit) include.push(hit.slug)
        else print(`SSENSE ${department}'s has no designer called "${name}". Skipped it.`)
      }
    }

    // Keep settings that setup does not ask about.
    const replacing = existsSync(PROFILE)
    const kept = replacing ? (JSON.parse(readFileSync(PROFILE, "utf8")) as Partial<Profile>) : {}
    const picks = readPicks()
    const profile = {
      gender: department,
      vault,
      seasons: seasonsFor(new Date()),
      skip: kept.skip ?? example.skip,
      sizes,
      garment,
      brands: { include },
      block: kept.block ?? { designers: [], origins: [], colors: [] },
      chart: kept.chart,
      body: kept.body,
      ease: kept.ease,
      weights: kept.weights ?? example.weights,
    }
    // Manual references have no SSENSE listing.
    for (const [key, refKey, label] of [
      ["bottom", "bottoms", "best-fitting pants"],
      ["tee", "tops", "best-fitting top"],
    ] as const) {
      if (refs[refKey]) picks.refs[refKey] = refs[refKey]
      else if (garment[key])
        picks.refs[refKey] = {
          label,
          source: "Your measurements.",
          sections: key === "bottom" ? ["bottoms"] : ["tops", "outerwear"],
          compare: key === "bottom" ? ["waist", "rise", "inseam", "leg_opening"] : ["chest", "shoulder", "length"],
        }
      else delete picks.refs[refKey]
    }
    if (
      picks.items.length &&
      !flags["keep-picks"] &&
      /^y/i.test(await ask("Clear your existing picks? (y/n)", replacing ? "n" : "y"))
    )
      picks.items = []
    const previousGender = kept.gender ?? "men"
    if (replacing && department !== previousGender) {
      for (const item of picks.items) item.gender ??= previousGender
    }
    saveJson(PROFILE, profile)
    const sizeLine = Object.entries(sizes)
      .map(([k, v]) => `${k} ${v.map((re) => re.slice(1, -1).replace(/\\/g, "")).join("/")}`)
      .join(", ")
    print(
      `Saved profile.json: ${department}'s, notes in ${vault}, sizes ${sizeLine || "none"}, designers ${include.join(", ") || "none"}.`,
    )

    writePicks(picks)
    // Rebuild Rack's picks data, so Picks shows your list and your fit references.
    await pull()
    print(
      `Picks: ${picks.items.length ? `kept ${picks.items.length}` : "empty; add pieces with: just rack pick add <SSENSE link>"}.`,
    )
    print("Next: just rack refresh")
  } finally {
    close()
  }
}

const SECTION: Record<string, string> = {
  bottom: "bottoms",
  tee: "tops",
  shirt: "tops",
  knit: "tops",
  outer: "outerwear",
  shoe: "shoes",
  dress: "one-pieces",
  jumpsuit: "one-pieces",
  bodysuit: "one-pieces",
}

// rack pick add <link> [size] | remove <link> | clear
async function pick(args: string[]) {
  const [action, url, size] = args
  const picks = readPicks()
  const save = () => writePicks(picks)
  if (action === "clear") {
    picks.items = []
    save()
    print("Your pick list is empty.")
    return
  }
  if (!url || (action !== "add" && action !== "remove"))
    throw new Error("Use: rack pick add <SSENSE link> [size] | remove <SSENSE link> | clear")
  const path = pathOf(url.split(/[?#]/)[0] ?? url)
  if (action === "remove") {
    const before = picks.items.length
    picks.items = picks.items.filter((p) => p.path !== path)
    save()
    print(
      before === picks.items.length
        ? "That piece was not in your picks."
        : `Removed. ${picks.items.length} left. Run: just pull`,
    )
    return
  }
  const profile = loadProfile()
  const facts = await product(url, profile.gender)
  const k = kind(facts.name ?? path)
  const section = SECTION[k]
  if (!section) throw new Error(`"${facts.name}" is an accessory. Picks hold clothes and shoes.`)
  const rows: SizeRow[] = facts.sizes ?? []
  const fit = bestFit(rows, k, profile, { elastic: elasticWaist(facts) })
  // When no measured size fits (SSENSE often measures only a few sizes), your usual size label is the better guess.
  const usual = labels(profile, k)
  const byLabel = rows.find((r) => r.stock > 0 && usual.some((re) => re.test(r.size)))?.size
  const fits = fit.verdict === "fits" || fit.verdict === "no data"
  const chosen = size
    ? rows.find((r) => r.size.toLowerCase() === size.toLowerCase())?.size
    : fits
      ? fit.size
      : (byLabel ?? fit.size)
  const why = size ? "your choice" : fits || !byLabel ? fit.verdict : "your usual size; the measured sizes do not fit"
  if (!chosen)
    throw new Error(
      size
        ? `No size "${size}". Sizes: ${rows.map((r) => r.size).join(", ")}`
        : "No size fits you. Add the size you want: rack pick add <link> <size>",
    )
  const note = !size && chosen === fit.size ? fit.note : undefined
  picks.items = [
    ...picks.items.filter((p) => p.path !== path),
    { path, gender: facts.gender, section, size: chosen, ...(note ? { note } : {}) },
  ]
  save()
  const n = picks.items.length
  print(`Added ${facts.brand} ${facts.name}, ${chosen} (${why}). ${n} ${n === 1 ? "pick" : "picks"}. Run: just pull`)
}

export { setup, pick }
