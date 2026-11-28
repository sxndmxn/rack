// `rack setup`: asks a few questions and writes profile.json, so nobody edits JSON by hand.
// `rack pick add|remove|clear`: edits apps/rack/picks.json the same way.
// Both read SSENSE through the signed-in browser (see cdp.ts), and only read.

import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { createInterface } from "node:readline/promises"
import { kind } from "./classify.ts"
import { bestFit } from "./fit.ts"
import { type Gender, loadProfile, METRICS, type Measures, root } from "./profile.ts"
import { pull } from "./pull.ts"
import { type Facts, inPage, pathOf, readDesigners, readFacts, type SizeRow } from "./ssense.ts"

const PROFILE = process.env.RACK_PROFILE ?? resolve(root, "profile.json")
const PICKS = resolve(root, "apps/rack/picks.json")

type Ref = { label: string; path: string; size: string; source: string; sections: string[]; compare: string[] }
type Pick = { path: string; section: string; size: string; note?: string }
type Picks = { refs: Record<string, Ref>; items: Pick[] }

const departmentOf = (url: string): Gender | null => (url.match(/\/en-[a-z]+\/(men|women)\//)?.[1] as Gender | undefined) ?? null

async function product(url: string, fallback: Gender): Promise<Facts & { path: string }> {
  const path = pathOf(url.split(/[?#]/)[0] ?? url)
  if (!/\/\d+$/.test(path)) throw new Error(`"${url}" is not an SSENSE product link.`)
  const gender = departmentOf(url) ?? fallback
  const facts = (await inPage<Record<string, Facts>>(readFacts, [path], gender))[path]
  if (!facts || facts.error) throw new Error(`Could not read ${url}: ${facts?.error ?? "no answer"}. Is the product still on SSENSE?`)
  return { ...facts, path }
}

// The seasons to scan, as SSENSE product-code prefixes: the current season and the next one.
export function seasonsFor(date: Date): string[] {
  const yy = date.getFullYear() % 100
  return date.getMonth() >= 6 ? [`${yy}2`, `${yy + 1}1`] : [`${yy}1`, `${yy}2`]
}

const exact = (label: string) => `^${label.trim().toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`
const list = (answer: string) => answer.split(",").map((s) => s.trim()).filter(Boolean)

export async function setup() {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const ask = async (question: string, fallback = "") => {
    const answer = (await rl.question(fallback ? `${question} [${fallback}] ` : `${question} `)).trim()
    return answer || fallback
  }
  try {
    console.log("Rack setup. Press Enter to accept the value in [brackets].\n")
    if (existsSync(PROFILE) && !/^y/i.test(await ask("profile.json already exists. Replace it? (y/n)", "n"))) {
      console.log("Nothing changed.")
      return
    }
    const example = JSON.parse(readFileSync(resolve(root, "profile.example.json"), "utf8")) as Record<string, unknown>

    let gender = ""
    while (gender !== "women" && gender !== "men") gender = (await ask("Do you shop SSENSE women's or men's? (women/men)")).toLowerCase()
    const department = gender as Gender
    const vault = await ask("Folder for your wardrobe notes:", "~/rack-wardrobe")

    const garment: Record<string, Measures & { tolerance: number }> = {}
    const refs: Record<string, Ref> = {}
    const sizes: Record<string, string[]> = {}
    const bestFitOf = async (key: "bottom" | "tee", what: string, metrics: (typeof METRICS)[number][]) => {
      console.log(`\nYour best-fitting ${what}.`)
      for (;;) {
        const url = await ask(`Paste its SSENSE link, or press Enter to type its measurements instead:`)
        if (!url) break
        try {
          const facts = await product(url, department)
          const rows = (facts.sizes ?? []).filter((s) => Object.keys(s.m).length)
          if (!rows.length) {
            console.log("SSENSE lists no measurements for this piece. Try another link, or press Enter.")
            continue
          }
          rows.forEach((s, i) => console.log(`  ${i + 1}. ${s.size}`))
          const pick = rows[Number(await ask(`Which size do you own? (1-${rows.length})`)) - 1]
          if (!pick) continue
          garment[key] = { ...Object.fromEntries(metrics.filter((m) => pick.m[m] !== undefined).map((m) => [m, Math.round(pick.m[m] ?? 0)])), tolerance: 2 }
          sizes[key] = [exact(pick.size)]
          refs[key === "bottom" ? "bottoms" : "tops"] = {
            label: `${facts.name ?? "Best fit"} ${pick.size}`,
            path: facts.path,
            size: pick.size,
            source: "Your best fit, from its SSENSE size chart.",
            sections: key === "bottom" ? ["bottoms"] : ["tops", "outerwear"],
            compare: metrics,
          }
          console.log(`  Saved: ${Object.entries(garment[key]).filter(([m]) => m !== "tolerance").map(([m, cm]) => `${m.replace("_", " ")} ${cm} cm`).join(", ")}.`)
          return
        } catch (error) {
          console.log(`  ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      console.log("Lay it flat and measure it in cm. Press Enter to skip a measurement.")
      const typed: Measures = {}
      for (const m of metrics) {
        const cm = Number(await ask(`  ${m.replace("_", " ")} (cm):`))
        if (cm > 0) typed[m] = cm
      }
      if (Object.keys(typed).length) garment[key] = { ...typed, tolerance: 2 }
    }
    await bestFitOf("bottom", "pants or jeans", ["waist", "rise", "inseam", "leg_opening"])
    await bestFitOf("tee", "T-shirt or top", ["chest", "shoulder", "length"])

    console.log("\nYour sizes, written as SSENSE shows them on product pages, comma separated. Example: S, FR 36, IT 40.")
    const topSize = (sizes.tee ?? []).map((re) => re.slice(1, -1).replace(/\\/g, "")).join(", ")
    const bottomSize = (sizes.bottom ?? []).map((re) => re.slice(1, -1).replace(/\\/g, "")).join(", ")
    const askSizes = async (k: string, label: string, fallback: string) => {
      const answer = list(await ask(`  ${label}:`, fallback))
      if (answer.length) sizes[k] = answer.map(exact)
    }
    await askSizes("bottom", "Pants, jeans, skirts and shorts", bottomSize)
    await askSizes("tee", "T-shirts and tops", topSize)
    await askSizes("shirt", "Shirts and blouses", topSize)
    await askSizes("knit", "Knits and sweaters", topSize)
    await askSizes("outer", "Jackets and coats", topSize)
    await askSizes("shoe", "Shoes", "")

    console.log("\nDesigners you love, comma separated. Rack always scans them. Press Enter to skip.")
    const loved = list(await ask("  Designers:"))
    const include: string[] = []
    if (loved.length) {
      const { designers } = await inPage<{ designers: { name: string; slug: string }[] }>(readDesigners, department)
      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "")
      for (const name of loved) {
        const hit = designers.find((d) => norm(d.name) === norm(name)) ?? designers.find((d) => norm(d.name).includes(norm(name)))
        if (hit) include.push(hit.slug)
        else console.log(`  SSENSE ${department}'s has no designer called "${name}". Skipped.`)
      }
      if (include.length) console.log(`  Found: ${include.join(", ")}`)
    }

    const profile = {
      gender: department,
      vault,
      seasons: seasonsFor(new Date()),
      skip: example.skip,
      sizes,
      garment,
      brands: { include, exclude: [] },
      weights: example.weights,
    }
    writeFileSync(PROFILE, `${JSON.stringify(profile, null, 2)}\n`)
    console.log(`\nWrote ${PROFILE}.`)

    // Rack compares picks with your best fit. A reference with no measurements of yours would show the author's.
    const picks = JSON.parse(readFileSync(PICKS, "utf8")) as Picks
    for (const [key, refKey, label] of [["bottom", "bottoms", "your best-fitting pants"], ["tee", "tops", "your best-fitting top"]] as const) {
      const old = picks.refs[refKey]
      if (refs[refKey]) picks.refs[refKey] = refs[refKey]
      else if (garment[key] && old) picks.refs[refKey] = { ...old, label, source: "Your measurements." }
      else delete picks.refs[refKey]
    }
    if (/^y/i.test(await ask("Rack comes with its author's picks. Start your own empty pick list? (y/n)", "y"))) picks.items = []
    writeFileSync(PICKS, `${JSON.stringify(picks, null, 2)}\n`)
    console.log(picks.items.length ? `Kept ${picks.items.length} picks.` : "Your pick list is empty. Add pieces with: just rack pick add <SSENSE link>")
    // Rebuild Rack's picks data, so Picks shows your list and your fit references.
    await pull()
    console.log("\nNext: just rack orders")
  } finally {
    rl.close()
  }
}

const SECTION: Record<string, string> = { bottom: "bottoms", tee: "tops", shirt: "tops", knit: "tops", outer: "outerwear", shoe: "shoes" }

// rack pick add <link> [size] | remove <link> | clear
export async function pick(args: string[]) {
  const [action, url, size] = args
  const picks = JSON.parse(readFileSync(PICKS, "utf8")) as Picks
  const save = () => writeFileSync(PICKS, `${JSON.stringify(picks, null, 2)}\n`)
  if (action === "clear") {
    picks.items = []
    save()
    console.log("Your pick list is empty.")
    return
  }
  if (!url || (action !== "add" && action !== "remove")) throw new Error("Use: rack pick add <SSENSE link> [size] | remove <SSENSE link> | clear")
  const path = pathOf(url.split(/[?#]/)[0] ?? url)
  if (action === "remove") {
    const before = picks.items.length
    picks.items = picks.items.filter((p) => p.path !== path)
    save()
    console.log(before === picks.items.length ? "That piece was not in your picks." : `Removed. ${picks.items.length} picks left. Run: just pull`)
    return
  }
  const profile = loadProfile()
  const facts = await product(url, profile.gender)
  const k = kind(facts.name ?? path)
  const section = SECTION[k]
  if (!section) throw new Error(`"${facts.name}" is an accessory. Picks hold clothes and shoes.`)
  const rows: SizeRow[] = facts.sizes ?? []
  const fit = bestFit(rows, k, profile)
  const chosen = size ? rows.find((r) => r.size.toLowerCase() === size.toLowerCase())?.size : fit.size
  if (!chosen) throw new Error(size ? `No size "${size}". Sizes: ${rows.map((r) => r.size).join(", ")}` : "No size fits you. Add the size you want: rack pick add <link> <size>")
  picks.items = [...picks.items.filter((p) => p.path !== path), { path, section, size: chosen, ...(fit.note ? { note: fit.note } : {}) }]
  save()
  console.log(`Added ${facts.brand} ${facts.name}, ${chosen} (${size ? "your choice" : fit.verdict}). ${picks.items.length} picks. Run: just pull`)
}
