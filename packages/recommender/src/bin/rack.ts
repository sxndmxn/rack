#!/usr/bin/env node
// rack: wardrobe catalog, fit and brand scorer for SSENSE. Run `rack help` for the commands.

import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { extname, resolve } from "node:path"
import { fromExport, fromMarkdown, fromOrders, ordersFromText } from "../catalog/importers.ts"
import { mergeAll, same } from "../catalog/merge.ts"
import { BASE, BASE_FILE } from "../catalog/base.ts"
import { readCatalog, writeCatalog } from "../catalog/notes.ts"
import { fileName, type Piece } from "../catalog/piece.ts"
import { type CatalogFile, type CatalogPiece, toCsv, toJson, webUrl } from "../catalog/exchange.ts"
import { loadProfile } from "../profile.ts"
import { brands, DATA, PUBLIC, rank, save, scan, wishlist } from "../commands.ts"
import { pull } from "../pull.ts"
import { refresh } from "../refresh.ts"
import { pick, setup } from "../setup.ts"
import { block } from "../block.ts"
import { horoscope } from "../horoscope.ts"
import { inPage, readOrders } from "../ssense.ts"
import { print, printError } from "../out.ts"

const HELP = `rack <command>

  setup [flags]                 Your profile and fit references. Asks questions, or takes them all as flags:
                                  --gender women|men  --vault <folder>
                                  --pants <SSENSE link> --pants-size <size>   (or --pants-cm "waist=36, rise=28, inseam=76, leg_opening=20")
                                  --top <SSENSE link> --top-size <size>       (or --top-cm "chest=50, shoulder=42, length=66")
                                  --pants-sizes "WAIST US 27, WAIST US 28"  --top-sizes "S, M"  --shoes "IT 38, IT 38.5"
                                  --designers "Acne Studios, The Row"  --keep-picks  --replace
  refresh                       Every step after setup: orders, wardrobe notes, Rack copy, wishlist, brands, scan, rank
  pick add <link> [size]        Add an SSENSE piece to Rack's picks (best size for you by default)
  pick remove <link> | clear    Remove one pick, or all of them
  chart [--json]                Your birth-chart placements and the style themes they give
  chart set <placement> <sign> ...
                                placements: venus, rising, sun, mars, moon. Example: chart set venus scorpio
  chart clear [<placement> ...] Remove placements, or the whole chart
  block [--json]                The designers, countries of origin and colors Rack never recommends
  block add|remove <what> <name> ...
                                what: designer, origin (a country, spelled as on SSENSE), or color
                                (black, white, gray, beige, brown, blue, green, red, pink, purple, yellow,
                                orange, metallic)
  orders [--from <file>]        Read SSENSE orders and returns into data/orders.json
  catalog import <source> [--write] [--md <file>]
                                source: orders | md | all | <export.json|.csv>
                                Without --write it only prints what it would do.
  catalog build                 Write apps/rack/public/data/wardrobe.json for Rack
  catalog export --json|--csv   Print the catalog
  wishlist                      Read your SSENSE wishlist and print your saved-style profile
  brands [--refresh]            Score every SSENSE designer against your wardrobe (listings cached 7 days)
  scan [slug ...]               List this season's pieces from your brands with sizes and stock
  rank [kind] [brand-regex]     Best size per piece for you, biggest discount first
  pull                          Refresh Rack's picks (apps/rack/picks.json)

Profile: profile.json at the repo root (copy profile.example.json). Live commands need the SSENSE
Chromium on port 9223 and only read pages.`

const [command, ...args] = process.argv.slice(2)
const flag = (name: string) => args.includes(name)
const option = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}

async function orders() {
  const from = option("--from")
  const data = from
    ? ordersFromText(JSON.parse(readFileSync(from, "utf8")) as Parameters<typeof ordersFromText>[0])
    : await inPage<{ orders: unknown[]; returned: string[]; error?: string }>(readOrders)
  if ("error" in data && data.error) throw new Error(data.error)
  save(resolve(DATA, "orders.json"), data)
  const items = (data.orders as { items: unknown[] }[]).reduce((n, o) => n + o.items.length, 0)
  print(`${data.orders.length} orders, ${items} items, ${data.returned.length} returned SKUs → data/orders.json`)
  if (from) print('Returns are unknown in this file: order items no other source lists get status "check".')
}

function sourcePieces(source: string, profile: ReturnType<typeof loadProfile>): Piece[] {
  const md = option("--md") ?? resolve(profile.vault, "../wardrobe.md")
  const ordersFile = resolve(DATA, "orders.json")
  switch (source) {
    case "orders":
      if (!existsSync(ordersFile)) throw new Error("No data/orders.json yet. Run: rack orders")
      return fromOrders(ordersFile)
    case "md":
      return fromMarkdown(md)
    case "all":
      return [...(existsSync(ordersFile) ? fromOrders(ordersFile) : []), ...(existsSync(md) ? fromMarkdown(md) : [])]
    default:
      if (!existsSync(source)) throw new Error(`Unknown source "${source}". Use orders, md, all, or an export file.`)
      return fromExport(source)
  }
}

function catalogImport() {
  const profile = loadProfile()
  const source = args[1] ?? "all"
  const incoming = sourcePieces(source, profile)
  const report = mergeAll(incoming)
  const existing = readCatalog(profile.vault)
  // Note names listed in .rackignore (one per line) are pieces you deleted on purpose: never create them again.
  const ignoreFile = resolve(profile.vault, ".rackignore")
  const ignored = new Set(
    existsSync(ignoreFile)
      ? readFileSync(ignoreFile, "utf8")
          .split("\n")
          .map((l) => l.trim().replace(/\.md$/, ""))
          .filter((l) => l && !l.startsWith("#"))
      : [],
  )
  const plan = report.pieces
    .map((p) => {
      const match = existing.find((e) => same(e.piece, p))
      return match ? { file: match.file, piece: p } : { piece: p }
    })
    .filter((step) => step.file || !ignored.has(fileName(step.piece)))
  if (ignored.size) print(`Skipping ${ignored.size} pieces listed in .rackignore.`)
  const bySource = incoming.reduce<Record<string, number>>((acc, p) => {
    for (const s of p.sources) acc[s] = (acc[s] ?? 0) + 1
    return acc
  }, {})
  const byKind = report.pieces.reduce<Record<string, number>>((acc, p) => {
    acc[p.kind] = (acc[p.kind] ?? 0) + 1
    return acc
  }, {})
  print(
    `Read ${incoming.length} lines: ${Object.entries(bySource)
      .map(([s, n]) => `${s} ${n}`)
      .join(", ")}`,
  )
  print(
    `${report.pieces.length} pieces after merging ${report.merged.length} duplicates: ${Object.entries(byKind)
      .map(([k, n]) => `${k} ${n}`)
      .join(", ")}`,
  )
  print(
    `${plan.filter((p) => p.file).length} match notes already in the catalog; ${plan.filter((p) => !p.file).length} would be new.`,
  )
  for (const step of plan.filter((p) => !p.file))
    print(`  new: ${fileName(step.piece)} (${step.piece.sources.join("+")})`)
  if (report.merged.length) {
    print("\nMerged:")
    for (const m of report.merged) print(`  ${m.into}\n    ← ${m.from.join("\n    ← ")}`)
  }
  if (report.unconfirmed.length) {
    print('\nOnly in SSENSE orders, so status "check" (maybe returned):')
    for (const p of report.unconfirmed)
      print(`  ${p.brand} ${p.color ?? ""} ${p.name} ${p.size ?? ""}`.replace(/\s+/g, " "))
  }
  const unknown = report.pieces.filter((p) => p.brand === "Unknown")
  if (unknown.length) print(`\nNo brand found for: ${unknown.map((p) => p.name).join("; ")}`)
  if (!flag("--write")) {
    print(`\nDry run. Add --write to write notes to ${profile.vault}`)
    return
  }
  const { created, updated } = writeCatalog(profile.vault, plan)
  print(`\nWrote ${created.length} new notes and updated ${updated.length} in ${profile.vault}`)
  const base = resolve(profile.vault, BASE_FILE)
  if (!existsSync(base)) {
    writeFileSync(base, BASE)
    print(`Added ${BASE_FILE}: open it in Obsidian for the catalog tables.`)
  }
}

// Exports use the same photo URLs as Rack. Only a build copies local images.
function catalogPieces(copyPhotos: boolean): CatalogPiece[] {
  const photos = resolve(PUBLIC, "photos")
  if (copyPhotos) mkdirSync(photos, { recursive: true })
  return readCatalog(loadProfile().vault).map((entry) => {
    const id = entry.file.replace(/\.md$/, "")
    const p: CatalogPiece = { ...entry.piece, id }
    if (p.url) {
      const url = webUrl(p.url)
      if (url) p.url = url
      else delete p.url
    }
    if (p.photo && !webUrl(p.photo, true)) {
      if (!URL.canParse(p.photo) && existsSync(p.photo) && statSync(p.photo, { throwIfNoEntry: false })?.isFile()) {
        const name = `${id.replace(/[^\w-]+/g, "-").toLowerCase()}${extname(p.photo)}`
        if (copyPhotos) copyFileSync(p.photo, resolve(photos, name))
        p.photo = `/data/photos/${encodeURIComponent(name)}`
      } else delete p.photo
    }
    return p
  })
}

function catalogBuild() {
  const pieces = catalogPieces(true)
  save(resolve(PUBLIC, "wardrobe.json"), { builtAt: new Date().toISOString(), pieces } satisfies CatalogFile)
  print(
    `${pieces.length} pieces → apps/rack/public/data/wardrobe.json (${pieces.filter((p) => p.photo).length} with photos)`,
  )
}

function catalogExport() {
  const pieces = catalogPieces(false).map(({ id: _id, ...p }) => p)
  process.stdout.write(flag("--csv") ? toCsv(pieces) : toJson(pieces))
}

const commands: Record<string, () => Promise<void> | void> = {
  orders,
  "catalog import": catalogImport,
  "catalog build": catalogBuild,
  "catalog export": catalogExport,
  pull,
  setup: () => setup(args),
  refresh,
  pick: () => pick(args),
  block: () => block(args),
  chart: () => horoscope(args),
  wishlist,
  brands,
  scan,
  rank,
  help: () => print(HELP),
}

const key = command === "catalog" ? `catalog ${args[0] ?? ""}` : (command ?? "help")
const run = commands[key]
if (!run) {
  printError(`Unknown command "${key}".\n\n${HELP}`)
  process.exitCode = 1
} else {
  try {
    await run()
  } catch (error) {
    printError(`rack ${key}: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
