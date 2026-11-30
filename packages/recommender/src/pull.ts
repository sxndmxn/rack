// Refreshes Rack's picks: reads every product in apps/rack/picks.json and writes apps/rack/src/data/items.json.
// Your fit references come from profile.json when it has garment measurements, else from picks.json's reference listings.

import { resolve } from "node:path"
import type { Kind } from "./classify.ts"
import { loadProfile, METRICS, type Measures, type Gender, root } from "./profile.ts"
import { type Facts, inPage, readFacts, readShownPrices, season } from "./ssense.ts"
import { load, save } from "./json.ts"
import { printError } from "./out.ts"

type Ref = {
  gender?: Gender
  label: string
  path?: string
  size?: string
  source: string
  sections: string[]
  compare: string[]
}
type Pick = {
  gender?: Gender
  path: string
  section: string
  size: string
  note?: string
  warn?: string
  saved?: boolean
}

const SECTION_KIND: Record<string, Kind> = { bottoms: "bottom", tops: "tee", outerwear: "tee" }

type Picks = { refs: Record<string, Ref>; items: Pick[] }
const picksFile = resolve(root, "apps/rack/picks.json")
const readPicks = (): Picks => load<Picks>(picksFile) ?? { refs: {}, items: [] }
const writePicks = (picks: Picks) => save(picksFile, picks)

const refKind = (ref: Ref): Kind => SECTION_KIND[ref.sections[0] ?? ""] ?? "tee"

async function pull() {
  const profile = loadProfile()
  const out = resolve(root, "apps/rack/src/data/items.json")
  const picks = readPicks()
  type ShownPrice = { now: number; regular: number } | null
  type Product = Facts & { shown?: ShownPrice }
  const listings: Record<Gender, Record<string, Product>> = { men: {}, women: {} }
  let failures = 0
  for (const gender of ["men", "women"] as const) {
    const itemPaths = [
      ...new Set(picks.items.filter((p) => (p.gender ?? profile.gender) === gender).map((p) => p.path)),
    ]
    const refPaths = Object.values(picks.refs).flatMap((ref) =>
      (ref.gender ?? profile.gender) === gender && !profile.garment[refKind(ref)] && ref.path ? [ref.path] : [],
    )
    const paths = [...new Set([...itemPaths, ...refPaths])]
    if (!paths.length) continue
    printError(`Reading ${paths.length} products in the ${gender}'s department.`)
    const byPath = await inPage<Record<string, Product>>(readFacts, paths, gender)
    listings[gender] = byPath
    for (const path of paths) {
      if (!byPath[path] || byPath[path].error) {
        failures++
        printError(`FAILED ${path}: ${byPath[path]?.error ?? "no product data"}`)
      }
    }
    const pricePaths = itemPaths.filter((path) => byPath[path] && !byPath[path].error)
    for (let start = 0; start < pricePaths.length; start += 15) {
      const batch = pricePaths.slice(start, start + 15)
      const shown = await inPage<Record<string, ShownPrice>>(readShownPrices, batch, gender)
      for (const path of batch) {
        const facts = byPath[path]
        if (facts) facts.shown = shown[path] ?? null
        if (!facts?.shown) printError(`NO SHOWN PRICE ${path}: using the server price`)
      }
    }
  }

  const refs = Object.fromEntries(
    Object.entries(picks.refs).map(([key, ref]) => {
      const mine = profile.garment[refKind(ref)]
      if (mine) {
        const m: Measures = Object.fromEntries(METRICS.filter((k) => mine[k] !== undefined).map((k) => [k, mine[k]]))
        return [key, { ...ref, source: "Your measurements from profile.json, laid flat.", m }]
      }
      const listing = ref.path ? listings[ref.gender ?? profile.gender][ref.path] : undefined
      return [key, { ...ref, m: listing?.sizes?.find((s) => s.size === ref.size)?.m ?? {} }]
    }),
  )
  const items = picks.items.flatMap((pick) => {
    const gender = pick.gender ?? profile.gender
    const p = listings[gender][pick.path]
    if (!p || p.error || !p.sku) return []
    const { shown: price, regular, ...facts } = p
    return [
      {
        ...facts,
        url: `https://www.ssense.com/en-us/${gender}/product/${p.path}`,
        season: season(p.sku),
        price: price ?? { now: regular ?? null, regular: regular ?? null, unchecked: true },
        ...pick,
      },
    ]
  })
  const unmatched = items.filter((item) => !item.sizes?.some((row) => row.size === item.size))
  for (const item of unmatched)
    printError(`NO SIZE "${item.size}" for ${item.path}. Listed: ${item.sizes?.map((r) => r.size).join(", ")}`)
  save(out, { checkedAt: new Date().toISOString(), refs, items })
  printError(`Wrote ${items.length} items to apps/rack/src/data/items.json.`)
  if (failures || unmatched.length) process.exitCode = 1
}

export { pull, readPicks, writePicks, type Ref }
