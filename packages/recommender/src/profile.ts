// The person the recommender works for: sizes, measurements, brands and weights.
// Read from profile.json at the repo root (or $RACK_PROFILE). Copy profile.example.json to start.

import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { resolve } from "node:path"
import { type Chart, PLACEMENTS, SIGNS } from "./chart.ts"
import { KINDS, type Kind } from "./classify.ts"

import type { Measures } from "./measures.ts"

type BodyMetric = "waist" | "hip" | "chest" | "shoulder" | "inseam" | "arm"

type Gender = "men" | "women"

type Block = { designers: string[]; origins: string[]; colors: string[] }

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
  // Designer slugs Rack always scans.
  brands: { include: string[] }
  // What Rack never recommends: designer slugs, countries of origin spelled as on SSENSE product pages, and color
  // families (COLORS in classify.ts).
  // Optional in the file. Edit it with: rack block
  block: Block
  // Birth-chart placements as sign names, for example { "venus": "scorpio" }. Optional. Edit it with: rack chart
  chart?: Chart
  // How brand scores mix: your wardrobe's look, SSENSE recommendations, and the designers' story (0 when missing).
  weights: { attribute: number; corec: number; story?: number }
}

const root = resolve(import.meta.dirname, "../../..")
const PROFILE = process.env.RACK_PROFILE ?? resolve(root, "profile.json")

const expand = (path: string) => (path.startsWith("~/") ? resolve(homedir(), path.slice(2)) : resolve(root, path))

function loadProfile(): Profile {
  if (!existsSync(PROFILE)) {
    throw new Error(`No profile at ${PROFILE}. Copy profile.example.json to profile.json and fill it in.`)
  }
  const p = JSON.parse(readFileSync(PROFILE, "utf8")) as Partial<Profile>
  const missing = (["vault", "seasons", "skip", "sizes", "garment", "brands", "weights"] as const).filter(
    (k) => p[k] === undefined,
  )
  if (missing.length) throw new Error(`profile.json is missing: ${missing.join(", ")}`)
  if (typeof p.skip !== "string") throw new Error("profile.json skip must be a regular expression.")
  try {
    new RegExp(p.skip, "i")
  } catch {
    throw new Error("Use a valid regular expression for profile.json skip.")
  }
  if (
    !p.weights ||
    [p.weights.attribute, p.weights.corec, p.weights.story ?? 0].some((n) => !Number.isFinite(n) || n < 0)
  )
    throw new Error("Use finite, nonnegative numbers for the brand weights.")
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
  const block: Block = {
    designers: p.block?.designers ?? [],
    origins: p.block?.origins ?? [],
    colors: p.block?.colors ?? [],
  }
  for (const [k, names] of Object.entries(block)) {
    if (!Array.isArray(names) || names.some((n) => typeof n !== "string"))
      throw new Error(`profile.json block.${k} must be a list of names in quotes`)
  }
  for (const [placement, sign] of Object.entries(p.chart ?? {})) {
    if (!(placement in PLACEMENTS))
      throw new Error(
        `profile.json chart: unknown placement "${placement}". Use: ${Object.keys(PLACEMENTS).join(", ")}`,
      )
    if (!(SIGNS as readonly string[]).includes(sign))
      throw new Error(`profile.json chart.${placement}: unknown sign "${sign}". Use: ${SIGNS.join(", ")}`)
  }
  return { ...(p as Profile), gender, block, vault: expand(p.vault as string) }
}

// The block list as tests: a designer by slug, a piece by its country of origin or by any of its colors.
// A piece with no origin passes the origin test.
function blocker(profile: Profile) {
  const designers = new Set(profile.block.designers)
  const origins = new Set(profile.block.origins.map((o) => o.toLowerCase()))
  const colors = new Set(profile.block.colors)
  return {
    designer: (slug: string) => designers.has(slug),
    origin: (origin: string | null | undefined) => Boolean(origin && origins.has(origin.toLowerCase())),
    color: (families: string[]) => families.some((c) => colors.has(c)),
  }
}

export { METRICS, type Measures, type Metric } from "./measures.ts"
export { type Block, type Gender, type Profile, root, PROFILE, loadProfile, blocker }
