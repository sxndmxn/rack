// What Rack shows. The picks are bundled; the wardrobe, brand scores and For you are files the recommender CLI writes
// to public/data (not committed), so they load at startup and may be missing.

import { piecesFromText, type CatalogFile, type CatalogPiece } from "@micro/recommender/catalog"
import type { Chart, Placement, Theme } from "@micro/recommender/chart"
import type { rankWeights } from "@micro/recommender/score"
import type { Data } from "./types"

const files = import.meta.glob<Data>("./data/items.json", { eager: true, import: "default" })
const picks = files["./data/items.json"] ?? { checkedAt: "", refs: {}, items: [] }

type BrandScore = {
  name: string
  slug: string
  score: number
  attribute: number
  corec: number
  // Files written before designer profiles have no story score.
  story?: number
  owned: boolean
  isNew: boolean
  reasons: string[]
}
type BrandsFile = {
  builtAt: string
  gender?: "men" | "women"
  attributeOnly: boolean
  weights?: { attribute: number; corec: number; story: number }
  brands: BrandScore[]
  blocked?: BrandScore[]
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url)
    if (!res.ok || !res.headers.get("content-type")?.includes("json")) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

// The top pieces per kind in your size, written by: just rack rank
type ForYouItem = {
  brand: string
  name: string
  kind: "bottom" | "outer" | "knit" | "shirt" | "tee" | "shoe" | "dress" | "jumpsuit" | "bodysuit"
  season?: string | null
  now: number
  regular: number
  size: string
  verdict: "fits" | "no data" | "check"
  note: string | null
  // Files written before origins and fabrics were scanned have neither.
  origin?: string | null
  composition?: string | null
  color?: string | null
  // With a birth chart: the theme the piece fits best, when it fits well (rack rank adds designer themes).
  chart?: { placement: Placement; words: string[] }
  url: string
  image: string
}
type ForYouFile = { checkedAt: string; weights?: ReturnType<typeof rankWeights>; items: ForYouItem[] }

// The block list and the choices for it, from the dev server's API (`just dev`). A static copy has no API: null.
type Counted = { name: string; pieces: number }
type BlockList = {
  designers: { slug: string; name: string }[]
  origins: string[]
  colors: string[]
  countries: Counted[]
  palette: Counted[]
}
type Reply<T> = { list?: T; messages?: string[]; error?: string }

// The birth chart and its style themes, written by: just rack chart (or rack rank).
type ChartFile = { chart: Chart; themes: Theme[] }

const readForYou = () => getJson<ForYouFile>("/data/foryou.json")

const [catalog, brands, foryou, chartFile, blockReply] = await Promise.all([
  getJson<CatalogFile>("/data/wardrobe.json"),
  getJson<BrandsFile>("/data/brands.json"),
  readForYou(),
  getJson<ChartFile>("/data/chart.json"),
  getJson<Reply<BlockList>>("/api/block"),
])
const blockList = blockReply?.list ?? null
// The API answers only on the dev server. Controls that change things show only then.
const editable = blockReply !== null

// Sends a change to the API. The CLI's own error line comes back as `error`.
async function post<T>(path: string, body: Record<string, string>): Promise<Reply<T>> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
    return (await res.json()) as Reply<T>
  } catch (error) {
    return { error: `Rack's server did not answer: ${error instanceof Error ? error.message : String(error)}` }
  }
}

const changeBlock = (action: "add" | "remove", what: "designer" | "origin" | "color", name: string) =>
  post<BlockList>("/api/block", { action, what, name })

// sign "none" clears the placement.
const changeChart = (placement: Placement, sign: string) => post<ChartFile>("/api/chart", { placement, sign })

// After a change, the files on disk are newer than the data this page loaded. Views then switch by a full load.
let stale = false
const markStale = () => {
  stale = true
}
const isStale = () => stale

// A file someone imported in Rack. It replaces the catalog in this browser until they clear it.
const IMPORT_KEY = "rack.import"

type Imported = { name: string; pieces: CatalogPiece[] }

function importedFile(name: string, text: string, format: "json" | "csv"): Imported {
  return { name, pieces: piecesFromText(text, format).map((p, i) => ({ ...p, id: `${i}-${p.brand}-${p.name}` })) }
}

function readImport(): Imported | null {
  try {
    const value = localStorage.getItem(IMPORT_KEY)
    if (!value) return null
    const saved = JSON.parse(value) as { name?: unknown }
    if (typeof saved?.name !== "string") return null
    return importedFile(saved.name, value, "json")
  } catch {
    return null
  }
}

const saveImport = (value: Imported) => localStorage.setItem(IMPORT_KEY, JSON.stringify(value))
const clearImport = () => localStorage.removeItem(IMPORT_KEY)

export {
  picks,
  type ForYouItem,
  type BlockList,
  type ChartFile,
  catalog,
  brands,
  foryou,
  readForYou,
  type ForYouFile,
  chartFile,
  blockList,
  editable,
  changeBlock,
  changeChart,
  markStale,
  isStale,
  type Imported,
  readImport,
  importedFile,
  saveImport,
  clearImport,
}
