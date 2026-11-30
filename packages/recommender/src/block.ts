// `rack block`: designers, countries of origin and colors that Rack never recommends, kept in profile.json under
// "block". A change takes effect at once: Brands and For you change without a new SSENSE read.
// `rack block --json` prints the list and the choices the Rack page offers.

import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { COLORS, colorsOf } from "./classify.ts"
import { blockLine, DATA, load, PUBLIC, ranked, save, saveForYou } from "./commands.ts"
import { type Block, blocker, type Gender, loadProfile, PROFILE } from "./profile.ts"
import { type Designer, designerMatches, inPage, readDesigners } from "./ssense.ts"
import { print } from "./out.ts"

const USE = "Use: rack block [--json], or rack block add|remove designer|origin|color <name> ..."

const FIELDS = { designer: "designers", origin: "origins", color: "colors" } as const

const FAMILIES = COLORS.map(([family]) => family)

// Every SSENSE designer: from the brands cache when `rack brands` has run, else from SSENSE.
async function designerIndex(gender: Gender): Promise<Designer[]> {
  const cache = load<{ gender?: Gender; designers: Record<string, { name: string }> }>(
    resolve(DATA, "brands-cache.json"),
  )
  if (cache?.gender === gender) return Object.entries(cache.designers).map(([slug, d]) => ({ slug, name: d.name }))
  return (await inPage<{ designers: Designer[] }>(readDesigners, gender)).designers
}

type Scanned = { origin?: string | null; color?: string | null; name: string }

const scanned = (): Scanned[] => load<{ candidates: Scanned[] }>(resolve(DATA, "candidates.json"))?.candidates ?? []

// How many scanned pieces have each value, most first.
function counts(values: string[]): { name: string; pieces: number }[] {
  const n = new Map<string, number>()
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1)
  return [...n]
    .map(([name, pieces]) => ({ name, pieces }))
    .toSorted((a, b) => b.pieces - a.pieces || a.name.localeCompare(b.name))
}

const show = (list: Block) =>
  [
    `Blocked designers: ${list.designers.join(", ") || "none"}`,
    `Blocked origins: ${list.origins.join(", ") || "none"}`,
    `Blocked colors: ${list.colors.join(", ") || "none"}`,
  ].join("\n")

// The list with designer names, and every country and color in the last scan with its piece count.
function listJson(list: Block, gender: Gender): string {
  const cache = load<{ gender?: Gender; designers: Record<string, { name: string }> }>(
    resolve(DATA, "brands-cache.json"),
  )
  const pieces = scanned()
  return JSON.stringify({
    designers: list.designers.map((slug) => ({
      slug,
      name: (cache?.gender === gender ? cache.designers[slug]?.name : undefined) ?? slug,
    })),
    origins: list.origins,
    colors: list.colors,
    countries: counts(pieces.flatMap((p) => (p.origin ? [p.origin] : []))),
    palette: counts(pieces.flatMap((p) => colorsOf(p.color ?? p.name))),
  })
}

async function resolveValues(field: keyof typeof FIELDS, action: string, names: string[], gender: Gender) {
  if (field === "designer") {
    const designers = await designerIndex(gender)
    // Only the exact name or slug: a partial name such as "Rick" could block the wrong designer.
    return names.map((name) => {
      const { exact, partial } = designerMatches(designers, name)
      if (exact) return exact.slug
      if (action === "remove") return name
      const near = partial.slice(0, 5).map((d) => `"${d.name}"`)
      throw new Error(
        `SSENSE ${gender}'s has no designer called "${name}".${near.length ? ` Did you mean ${near.join(", ")}?` : ""} Nothing changed.`,
      )
    })
  }
  if (field === "color") {
    return names.map((name) => {
      const family = name.toLowerCase()
      if (!FAMILIES.includes(family))
        throw new Error(`"${name}" is not a color Rack knows. Use: ${FAMILIES.join(", ")}`)
      return family
    })
  }
  // Origins as the scan spells them, so a name typed in lowercase matches and a misspelling shows.
  const origins = new Map(scanned().flatMap((p) => (p.origin ? [[p.origin.toLowerCase(), p.origin] as const] : [])))
  return names.map((name) => {
    const known = origins.get(name.toLowerCase())
    if (!known && action === "add" && origins.size)
      print(`No scanned piece lists "${name}" as its origin. Check the spelling: it blocks only an exact match.`)
    return known ?? name
  })
}

async function block(args: string[]) {
  const json = args.includes("--json")
  const [action, field, ...names] = args.filter((a) => a !== "--json")
  const profile = loadProfile()
  if (action === undefined) {
    print(json ? listJson(profile.block, profile.gender) : show(profile.block))
    return
  }
  const key = FIELDS[field as keyof typeof FIELDS]
  if ((action !== "add" && action !== "remove") || !key || !names.length) throw new Error(USE)
  const values = await resolveValues(field as keyof typeof FIELDS, action, names, profile.gender)

  const raw = JSON.parse(readFileSync(PROFILE, "utf8")) as { brands?: { include?: string[] }; block?: Partial<Block> }
  const unique = new Map(values.map((v) => [v.toLowerCase(), v]))
  const rest = profile.block[key].filter((v) => !unique.has(v.toLowerCase()))
  raw.block = { ...profile.block, [key]: action === "add" ? [...rest, ...unique.values()] : rest }
  // A blocked designer is never scanned, so it leaves the designers you always scan.
  const include = raw.brands?.include ?? []
  const unloved = key === "designers" && action === "add" ? include.filter((slug) => unique.has(slug)) : []
  if (raw.brands && unloved.length) raw.brands.include = include.filter((slug) => !unique.has(slug))
  save(PROFILE, raw)

  const next = loadProfile()
  if (!json) print(show(next.block))
  if (unloved.length) print(`Removed from the designers Rack always scans: ${unloved.join(", ")}`)
  if (action === "remove" && key === "designers")
    print("Unblocked designers are back in Brands. For you gets their pieces after: just rack refresh")

  // Brands: blocked designers move to "blocked", and unblocked ones move back in score order.
  const blocked = blocker(next)
  type Row = { slug: string; score: number }
  for (const file of [resolve(DATA, "brands.json"), resolve(PUBLIC, "brands.json")]) {
    const scored = load<{ brands: Row[]; blocked?: Row[] }>(file)
    if (!scored) continue
    const all = [...scored.brands, ...(scored.blocked ?? [])].toSorted((a, b) => b.score - a.score)
    save(file, {
      ...scored,
      brands: all.filter((b) => !blocked.designer(b.slug)),
      blocked: all.filter((b) => blocked.designer(b.slug)),
    })
  }
  if (existsSync(resolve(DATA, "candidates.json"))) {
    const result = ranked(false)
    print(`${blockLine(next.block, result.removed, result.noOrigin)} For you shows ${saveForYou(result)} pieces.`)
  }
  if (json) print(listJson(next.block, next.gender))
}

export { block }
