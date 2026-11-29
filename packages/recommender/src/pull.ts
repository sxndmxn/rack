// Refreshes Rack's picks: reads every product in apps/rack/picks.json and writes apps/rack/src/data/items.json.
// Your fit references come from profile.json when it has garment measurements, else from picks.json's reference listings.

import { readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import type { Kind } from "./classify.ts"
import { loadProfile, METRICS, type Measures, root } from "./profile.ts"
import { type Facts, inPage, readFacts, readShownPrices, season } from "./ssense.ts"
import { printError } from "./out.ts"

type Ref = { label: string; path: string; size: string; source: string; sections: string[]; compare: string[] }
type Pick = { path: string; section: string; size: string; note?: string; warn?: string; saved?: boolean }

const SECTION_KIND: Record<string, Kind> = { bottoms: "bottom", tops: "tee", outerwear: "tee" }

async function pull() {
  const profile = loadProfile()
  const picksFile = resolve(root, "apps/rack/picks.json")
  const out = resolve(root, "apps/rack/src/data/items.json")
  const picks = JSON.parse(readFileSync(picksFile, "utf8")) as { refs: Record<string, Ref>; items: Pick[] }
  const paths = [...new Set([...picks.items.map((i) => i.path), ...Object.values(picks.refs).map((r) => r.path)])]
  printError(`Reading ${paths.length} products. This takes about ${Math.ceil((paths.length * 5.2) / 60)} min.`)
  const byPath = await inPage<Record<string, Facts & { shown?: { now: number; regular: number } | null }>>(
    readFacts,
    paths,
    profile.gender,
  )
  const shown = await inPage<Record<string, { now: number; regular: number } | null>>(
    readShownPrices,
    paths.filter((p) => !byPath[p]?.error),
    profile.gender,
  )
  for (const [path, price] of Object.entries(shown)) {
    const facts = byPath[path]
    if (facts) facts.shown = price
  }
  const failed = Object.values(byPath).filter((p) => p.error)
  for (const p of failed) printError(`FAILED ${p.path}: ${p.error}`)
  for (const p of Object.values(byPath))
    if (!p.error && !p.shown) printError(`NO SHOWN PRICE ${p.path}: using the server price`)

  const refs = Object.fromEntries(
    Object.entries(picks.refs).map(([key, ref]) => {
      const kind = SECTION_KIND[ref.sections[0] ?? ""] ?? "tee"
      const mine = profile.garment[kind]
      if (mine) {
        const m: Measures = Object.fromEntries(METRICS.filter((k) => mine[k] !== undefined).map((k) => [k, mine[k]]))
        return [key, { ...ref, source: "Your measurements from profile.json, laid flat.", m }]
      }
      const listing = byPath[ref.path]
      return [key, { ...ref, m: listing?.sizes?.find((s) => s.size === ref.size)?.m ?? {} }]
    }),
  )
  const items = picks.items.flatMap((pick) => {
    const p = byPath[pick.path]
    if (!p || p.error || !p.sku) return []
    const { shown: price, regular, ...facts } = p
    return [
      {
        ...facts,
        url: `https://www.ssense.com/en-us/${profile.gender}/product/${p.path}`,
        season: season(p.sku),
        price: price ?? { now: regular, regular, unchecked: true },
        ...pick,
      },
    ]
  })
  const unmatched = items.filter((item) => !item.sizes?.some((row) => row.size === item.size))
  for (const item of unmatched)
    printError(`NO SIZE "${item.size}" for ${item.path}. Listed: ${item.sizes?.map((r) => r.size).join(", ")}`)
  writeFileSync(out, `${JSON.stringify({ checkedAt: new Date().toISOString(), refs, items }, null, 2)}\n`)
  printError(`Wrote ${items.length} items to apps/rack/src/data/items.json.`)
  if (failed.length || unmatched.length) process.exitCode = 1
}

export { pull }
