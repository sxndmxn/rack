// What Rack shows. The picks are bundled; the wardrobe, brand scores and For you are files the recommender CLI writes
// to public/data (not committed), so they load at startup and may be missing.

import type { CatalogFile, CatalogPiece } from "@micro/recommender/catalog"
import raw from "./data/items.json"
import type { Data } from "./types"

const picks = raw as Data

type BrandScore = {
  name: string
  slug: string
  score: number
  attribute: number
  corec: number
  owned: boolean
  isNew: boolean
  reasons: string[]
}
type BrandsFile = { builtAt: string; gender?: "men" | "women"; attributeOnly: boolean; brands: BrandScore[] }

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
  kind: "bottom" | "outer" | "knit" | "shirt" | "tee" | "shoe"
  season?: string | null
  now: number
  regular: number
  size: string
  verdict: "fits" | "no data" | "check"
  note: string | null
  // Files written before origins and fabrics were scanned have neither.
  origin?: string | null
  composition?: string | null
  url: string
  image: string
}
type ForYouFile = { checkedAt: string; items: ForYouItem[] }

const catalog = await getJson<CatalogFile>("/data/wardrobe.json")
const brands = await getJson<BrandsFile>("/data/brands.json")
const foryou = await getJson<ForYouFile>("/data/foryou.json")

// A file someone imported in Rack. It replaces the catalog in this browser until they clear it.
const IMPORT_KEY = "rack.import"

type Imported = { name: string; pieces: CatalogPiece[] }

function readImport(): Imported | null {
  try {
    const value = localStorage.getItem(IMPORT_KEY)
    return value ? (JSON.parse(value) as Imported) : null
  } catch {
    return null
  }
}

const saveImport = (value: Imported) => localStorage.setItem(IMPORT_KEY, JSON.stringify(value))
const clearImport = () => localStorage.removeItem(IMPORT_KEY)

export { picks, type ForYouItem, catalog, brands, foryou, type Imported, readImport, saveImport, clearImport }
