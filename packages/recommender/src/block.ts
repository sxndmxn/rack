// `rack block`: designers and countries of origin that Rack never recommends, kept in profile.json under "block".
// A block takes effect at once: Brands and For you drop the pieces without a new SSENSE read.

import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { blockLine, DATA, load, PUBLIC, ranked, save, saveForYou } from "./commands.ts"
import { type Block, blocker, type Gender, loadProfile, PROFILE } from "./profile.ts"
import { type Designer, designerMatches, inPage, readDesigners } from "./ssense.ts"
import { print } from "./out.ts"

const USE = "Use: rack block, or rack block add|remove designer|origin <name> ..."

const FIELDS = { designer: "designers", origin: "origins" } as const

// Every SSENSE designer: from the brands cache when `rack brands` has run, else from SSENSE.
async function designerIndex(gender: Gender): Promise<Designer[]> {
  const cache = load<{ designers: Record<string, { name: string }> }>(resolve(DATA, "brands-cache.json"))
  if (cache) return Object.entries(cache.designers).map(([slug, d]) => ({ slug, name: d.name }))
  return (await inPage<{ designers: Designer[] }>(readDesigners, gender)).designers
}

// Origins as the scan spells them, so a name typed in lowercase matches and a misspelling shows.
function scannedOrigins(): Map<string, string> {
  const data = load<{ candidates: { origin?: string | null }[] }>(resolve(DATA, "candidates.json"))
  const origins = (data?.candidates ?? []).flatMap((c) => (c.origin ? [c.origin] : []))
  return new Map(origins.map((o) => [o.toLowerCase(), o]))
}

const show = (list: Block) =>
  [
    `Blocked designers: ${list.designers.join(", ") || "none"}`,
    `Blocked origins: ${list.origins.join(", ") || "none"}`,
  ].join("\n")

async function block(args: string[]) {
  const [action, field, ...names] = args
  const profile = loadProfile()
  if (action === undefined) {
    print(show(profile.block))
    return
  }
  const key = FIELDS[field as keyof typeof FIELDS]
  if ((action !== "add" && action !== "remove") || !key || !names.length) throw new Error(USE)

  let values: string[]
  if (key === "designers") {
    const designers = await designerIndex(profile.gender)
    // Only the exact name or slug: a partial name such as "Rick" could block the wrong designer.
    values = names.map((name) => {
      const { exact, partial } = designerMatches(designers, name)
      if (exact) return exact.slug
      if (action === "remove") return name
      const near = partial.slice(0, 5).map((d) => `"${d.name}"`)
      throw new Error(
        `SSENSE ${profile.gender}'s has no designer called "${name}".${near.length ? ` Did you mean ${near.join(", ")}?` : ""} Nothing changed.`,
      )
    })
  } else {
    const origins = scannedOrigins()
    values = names.map((name) => {
      const known = origins.get(name.toLowerCase())
      if (!known && action === "add" && origins.size)
        print(`No scanned piece lists "${name}" as its origin. Check the spelling: it blocks only an exact match.`)
      return known ?? name
    })
  }

  const raw = JSON.parse(readFileSync(PROFILE, "utf8")) as { brands?: { include?: string[] }; block?: Partial<Block> }
  const lower = new Set(values.map((v) => v.toLowerCase()))
  const rest = profile.block[key].filter((v) => !lower.has(v.toLowerCase()))
  raw.block = { ...profile.block, [key]: action === "add" ? [...rest, ...values] : rest }
  // A blocked designer is never scanned, so it leaves the designers you always scan.
  const include = raw.brands?.include ?? []
  const unloved = key === "designers" && action === "add" ? include.filter((slug) => lower.has(slug)) : []
  if (raw.brands && unloved.length) raw.brands.include = include.filter((slug) => !lower.has(slug))
  writeFileSync(PROFILE, `${JSON.stringify(raw, null, 2)}\n`)

  const next = loadProfile()
  print(show(next.block))
  if (unloved.length) print(`Removed from the designers Rack always scans: ${unloved.join(", ")}`)
  if (action === "remove" && key === "designers") {
    print("Unblocked designers come back after their next scan. Run: just rack refresh")
  }

  const blocked = blocker(next)
  for (const file of [resolve(DATA, "brands.json"), resolve(PUBLIC, "brands.json")]) {
    const scored = load<{ brands: { slug: string }[] }>(file)
    if (scored) save(file, { ...scored, brands: scored.brands.filter((b) => !blocked.designer(b.slug)) })
  }
  if (!existsSync(resolve(DATA, "candidates.json"))) return
  const { checkedAt, rows, removed, noOrigin } = ranked(false)
  print(`${blockLine(next.block, removed, noOrigin)} For you shows ${saveForYou(checkedAt, rows)} pieces.`)
}

export { block }
