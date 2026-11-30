// Scores brands against your wardrobe. Each piece becomes features (kind, color, fabric, cut, price tier, origin);
// your wardrobe and each brand become feature shares; the score is their cosine similarity, blended with how often
// SSENSE recommends the brand next to pieces you own. Every score comes with the shared features that drive it.

import { colorFamily, fabricFamily, garment, kind, silhouettes, tier } from "./classify.ts"

type FeatureSource = {
  name: string
  price?: number | undefined
  fabric?: string | null | undefined
  origin?: string | null | undefined
}
type Vector = Map<string, number>

function features(p: FeatureSource): string[] {
  const k = kind(p.name)
  const out = [`kind:${k}`]
  const g = garment(p.name)
  if (g) out.push(`garment:${g}`)
  const c = colorFamily(p.name)
  if (c) out.push(`color:${c}`)
  const f = fabricFamily(`${p.fabric ?? ""} ${p.name}`)
  if (f) out.push(`fabric:${f}`)
  for (const s of silhouettes(p.name)) out.push(`cut:${s}`)
  const t = tier(p.price)
  if (t) out.push(`tier:${t}`)
  if (p.origin) out.push(`origin:${p.origin.toLowerCase()}`)
  return out
}

// Shares: each feature's count divided by the number of pieces, so brands with 10 or 120 listings compare fairly.
function vector(sources: FeatureSource[], weight = 1): Vector {
  const v: Vector = new Map()
  if (!sources.length) return v
  for (const s of sources) for (const f of features(s)) v.set(f, (v.get(f) ?? 0) + weight / sources.length)
  return v
}

function add(a: Vector, b: Vector): Vector {
  const out = new Map(a)
  for (const [f, w] of b) out.set(f, (out.get(f) ?? 0) + w)
  return out
}

function cosine(a: Vector, b: Vector): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (const [f, w] of a) {
    na += w * w
    dot += w * (b.get(f) ?? 0)
  }
  for (const w of b.values()) nb += w * w
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

const LABELS: Record<string, string> = {
  "kind:bottom": "bottoms",
  "kind:tee": "tees",
  "kind:shirt": "shirts",
  "kind:knit": "knits",
  "kind:outer": "outerwear",
  "kind:shoe": "shoes",
  "kind:accessory": "accessories",
  "tier:under-300": "under $300",
  "tier:300-700": "$300–700",
  "tier:700-1500": "$700–1,500",
  "tier:over-1500": "over $1,500",
}

const label = (feature: string): string => {
  if (LABELS[feature]) return LABELS[feature]
  const [group, value] = feature.split(":")
  if (group === "cut") return `${value} cut`
  if (group === "origin") return `made in ${value}`
  return value ?? feature
}

// The features that set this brand apart in your direction: above the average brand, and present in your wardrobe.
function reasons(wardrobe: Vector, brand: Vector, average: Vector, count = 3): string[] {
  return [...brand.entries()]
    .map(([f, w]) => [f, (w - (average.get(f) ?? 0)) * (wardrobe.get(f) ?? 0)] as const)
    .filter(([, w]) => w > 0)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([f]) => label(f))
}

type BrandInput = { name: string; slug: string; listings: FeatureSource[]; firstSeen: string }
type BrandScore = {
  name: string
  slug: string
  score: number
  attribute: number
  corec: number
  story: number
  owned: boolean
  isNew: boolean
  reasons: string[]
  listings: number
}

// Inverse brand frequency: a feature most brands share (black, $300–700) says little about fit to your taste.
function idf(brands: Vector[]): Map<string, number> {
  const df = new Map<string, number>()
  for (const v of brands) for (const f of v.keys()) df.set(f, (df.get(f) ?? 0) + 1)
  return new Map([...df].map(([f, n]) => [f, Math.log((1 + brands.length) / (1 + n)) + 1]))
}

const weigh = (v: Vector, w: Map<string, number>): Vector => new Map([...v].map(([f, x]) => [f, x * (w.get(f) ?? 1)]))

// A designer's story as features: each theme counts 1, each keyword 0.5.
function storyVector(themes: string[], keywords: string[]): Vector {
  const v: Vector = new Map()
  for (const t of themes) v.set(`theme:${t}`, 1)
  for (const k of keywords) v.set(`kw:${k}`, 0.5)
  return v
}

// The two themes this designer shares most with your taste, for the reason line: "story: workwear, denim".
function storyReason(taste: Vector, told: Vector): string | null {
  const shared = [...told]
    .filter(([f]) => f.startsWith("theme:") && (taste.get(f) ?? 0) > 0)
    .map(([f, w]) => [f.slice(6), w * (taste.get(f) ?? 0)] as const)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([t]) => t)
  return shared.length ? `story: ${shared.join(", ")}` : null
}

// The story part: how close what SSENSE writes about a designer (themes, keywords) is to the designers you like.
type Story = { vectors: Map<string, Vector>; taste: Vector }

const rankWeights = (chart: boolean) =>
  chart
    ? { brand: 0.45, wardrobe: 0.25, discount: 0.15, chart: 0.15 }
    : { brand: 0.5, wardrobe: 0.3, discount: 0.2, chart: 0 }

type Weights = { attribute: number; corec: number; story?: number }

function brandWeights(weights: Weights, corec: boolean, story: boolean) {
  const co = corec ? weights.corec : 0
  const st = story ? (weights.story ?? 0) : 0
  const total = weights.attribute + co + st
  return total
    ? { attribute: weights.attribute / total, corec: co / total, story: st / total }
    : { attribute: 1, corec: 0, story: 0 }
}

function scoreBrands(options: {
  wardrobe: Vector
  brands: BrandInput[]
  owned: Set<string>
  corec: Map<string, number> | null
  weights: Weights
  newSince: string
  minListings?: number
  story?: Story | null
}): BrandScore[] {
  const { wardrobe, brands, owned, corec, weights, newSince, minListings = 5, story = null } = options
  const mix = brandWeights(weights, corec !== null, story !== null)
  const ws = mix.story
  const storyIdf = story ? idf([...story.vectors.values()]) : new Map<string, number>()
  const taste = story ? weigh(story.taste, storyIdf) : new Map<string, number>()
  // Brands you own get recommended next to your pieces most of all. Scale against the top brand you do not own yet,
  // with a square root, so new brands spread over the range instead of sitting near zero.
  const fresh = corec ? [...corec].filter(([slug]) => !owned.has(slug)).map(([, n]) => n) : []
  const top = Math.sqrt(Math.max(1, ...fresh))
  const eligible = brands.filter((b) => b.listings.length >= minListings).map((b) => ({ b, v: vector(b.listings) }))
  const weights_ = idf(eligible.map((e) => e.v))
  const mine = weigh(wardrobe, weights_)
  const average: Vector = new Map()
  for (const { v } of eligible)
    for (const [f, x] of weigh(v, weights_)) average.set(f, (average.get(f) ?? 0) + x / eligible.length)
  return eligible
    .map(({ b, v: raw }) => {
      const v = weigh(raw, weights_)
      const attribute = cosine(mine, v)
      const co = corec ? Math.min(1, Math.sqrt(corec.get(b.slug) ?? 0) / top) : 0
      const told = weigh(story?.vectors.get(b.slug) ?? new Map<string, number>(), storyIdf)
      const st = ws ? cosine(taste, told) : 0
      const score = mix.attribute * attribute + mix.corec * co + ws * st
      const shared = ws ? storyReason(taste, told) : null
      return {
        name: b.name,
        slug: b.slug,
        score,
        attribute,
        corec: co,
        story: st,
        owned: owned.has(b.slug),
        isNew: b.firstSeen >= newSince,
        reasons: shared ? [...reasons(mine, v, average), shared] : reasons(mine, v, average),
        listings: b.listings.length,
      }
    })
    .toSorted((a, b) => b.score - a.score)
}

export {
  type FeatureSource,
  type Vector,
  vector,
  add,
  cosine,
  type BrandInput,
  type Story,
  storyVector,
  brandWeights,
  rankWeights,
  scoreBrands,
}
