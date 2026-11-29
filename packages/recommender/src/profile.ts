// The person the recommender works for: sizes, measurements, brands and weights.
// Read from profile.json at the repo root (or $RACK_PROFILE). Copy profile.example.json to start.

import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { resolve } from "node:path"
import { KINDS, type Kind } from "./classify.ts"

import type { Measures } from "./measures.ts"

type BodyMetric = "waist" | "hip" | "chest" | "shoulder" | "inseam" | "arm"

type Gender = "men" | "women"

type Profile = {
  // Which SSENSE department to read: listings, product pages, designers and recommendations. Default "men".
  gender: Gender
  vault: string
  seasons: string[]
  skip: string
  // Size labels you wear, per kind: one pattern, or a list in order of preference (first match in stock wins).
  sizes: Partial<Record<Kind, string | string[]>>
  // Flat measurements (cm) of a piece of each kind that fits you, laid flat as SSENSE measures.
  garment: Partial<Record<Kind, Measures & { tolerance?: number }>>
  // Body measurements (cm, circumferences for waist, hip and chest). Used when a kind has no garment entry.
  body?: Partial<Record<BodyMetric, number>>
  // Extra room (cm, circumference for waist and chest) a kind adds over the body. Defaults in fit.ts.
  ease?: Partial<Record<Kind, Measures>>
  brands: { include: string[]; exclude: string[] }
  weights: { attribute: number; corec: number }
}

const root = resolve(import.meta.dirname, "../../..")

const expand = (path: string) => (path.startsWith("~/") ? resolve(homedir(), path.slice(2)) : resolve(root, path))

function loadProfile(): Profile {
  const file = process.env.RACK_PROFILE ?? resolve(root, "profile.json")
  if (!existsSync(file)) {
    throw new Error(`No profile at ${file}. Copy profile.example.json to profile.json and fill it in.`)
  }
  const p = JSON.parse(readFileSync(file, "utf8")) as Partial<Profile>
  const missing = (["vault", "seasons", "skip", "sizes", "garment", "brands", "weights"] as const).filter(
    (k) => p[k] === undefined,
  )
  if (missing.length) throw new Error(`profile.json is missing: ${missing.join(", ")}`)
  for (const k of Object.keys(p.sizes ?? {})) {
    if (!KINDS.includes(k as Kind)) throw new Error(`profile.json sizes: unknown kind "${k}". Use: ${KINDS.join(", ")}`)
  }
  for (const [k, value] of Object.entries(p.sizes ?? {})) {
    for (const re of Array.isArray(value) ? value : [value]) {
      try {
        new RegExp(re)
      } catch {
        throw new Error(`profile.json sizes.${k}: "${re}" is not a valid regular expression`)
      }
    }
  }
  const gender = p.gender ?? "men"
  if (gender !== "men" && gender !== "women") throw new Error(`profile.json gender: "${gender}". Use "men" or "women".`)
  return { ...(p as Profile), gender, vault: expand(p.vault as string) }
}

export { METRICS, type Measures, type Metric } from "./measures.ts"
export { type BodyMetric, type Gender, type Profile, root, loadProfile }
