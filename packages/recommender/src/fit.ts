// Picks the best size of a piece from SSENSE's per-size flat measurements.
// Basis, in order: your garment for that kind, your tee for tops, your body plus ease, then your size labels.

import type { Kind } from "./classify.ts"
import { METRICS, type Measures, type Metric, type Profile } from "./profile.ts"
import type { SizeRow } from "./ssense.ts"

export type Verdict = "fits" | "tight" | "loose" | "check" | "no data"
export type Fit = {
  size: string | null
  stock: number
  basis: "garment" | "tee" | "body" | "label" | "none"
  verdict: Verdict
  deltas: Measures
  note?: string
}

// Circumference ease (cm) each kind adds over the body, and shoulder room. Override in profile.ease.
const EASE: Record<Kind, Measures> = {
  bottom: { waist: 2 },
  tee: { chest: 12, shoulder: 2 },
  shirt: { chest: 14, shoulder: 2 },
  knit: { chest: 16, shoulder: 2 },
  outer: { chest: 22, shoulder: 4 },
  shoe: {},
  accessory: {},
}

const PRIMARY: Partial<Record<Kind, Metric>> = { bottom: "waist", tee: "chest", shirt: "chest", knit: "chest", outer: "chest" }
const TOPS: Kind[] = ["shirt", "knit", "outer"]

type Target = { ref: Measures; tolerance: number; basis: Fit["basis"] }

export function target(profile: Profile, kind: Kind): Target | null {
  const own = profile.garment[kind]
  if (own) return { ref: strip(own), tolerance: own.tolerance ?? 2, basis: "garment" }
  const tee = profile.garment.tee
  if (tee && TOPS.includes(kind)) return { ref: strip(tee), tolerance: tee.tolerance ?? 2, basis: "tee" }
  const body = profile.body
  if (!body) return null
  const ease = { ...EASE[kind], ...profile.ease?.[kind] }
  const ref: Measures = {}
  // SSENSE measures waist and chest flat, so a circumference halves.
  if (kind === "bottom") {
    if (body.waist) ref.waist = (body.waist + (ease.waist ?? 0)) / 2
    if (body.inseam) ref.inseam = body.inseam
  } else if (PRIMARY[kind]) {
    if (body.chest) ref.chest = (body.chest + (ease.chest ?? 0)) / 2
    if (body.shoulder) ref.shoulder = body.shoulder + (ease.shoulder ?? 0)
    if (body.arm) ref.sleeve_length = body.arm
  }
  return Object.keys(ref).length ? { ref, tolerance: 3, basis: "body" } : null
}

const strip = (m: Measures & { tolerance?: number }): Measures =>
  Object.fromEntries(Object.entries(m).filter(([k]) => (METRICS as readonly string[]).includes(k))) as Measures

export function bestFit(sizes: SizeRow[], kind: Kind, profile: Profile): Fit {
  const t = target(profile, kind)
  const measured = sizes.filter((s) => Object.keys(s.m).length)
  if (t && measured.length) {
    const primary = PRIMARY[kind]
    const scored = measured.map((s) => {
      const deltas: Measures = {}
      let sum = 0
      let weight = 0
      for (const metric of METRICS) {
        const want = t.ref[metric]
        const have = s.m[metric]
        if (want === undefined || have === undefined) continue
        const d = Math.round(have - want)
        deltas[metric] = d
        const w = metric === primary ? 2 : 1
        sum += Math.abs(d) * w
        weight += w
      }
      return { s, deltas, score: weight ? sum / weight : Number.POSITIVE_INFINITY }
    })
    const inStock = scored.filter((x) => x.s.stock > 0).sort((a, b) => a.score - b.score)
    const best = inStock[0]
    const overall = [...scored].sort((a, b) => a.score - b.score)[0]
    if (best && Number.isFinite(best.score)) {
      const values = Object.entries(best.deltas) as [Metric, number][]
      const off = values.filter(([, d]) => Math.abs(d) > t.tolerance)
      const p = primary ? best.deltas[primary] : undefined
      const verdict: Verdict = !off.length
        ? "fits"
        : p !== undefined && p < -t.tolerance
          ? "tight"
          : p !== undefined && p > t.tolerance
            ? "loose"
            : "check"
      const notes = [
        verdict === "check" ? `check ${off.map(([m, d]) => `${m} ${d > 0 ? "+" : ""}${d}`).join(", ")}` : null,
        overall && overall.s.size !== best.s.size && overall.s.stock === 0 ? `${overall.s.size} fits better but is sold out` : null,
        t.basis === "tee" ? "compared with your tee" : null,
        t.basis === "body" ? "from body measurements plus ease" : null,
      ].filter(Boolean)
      return { size: best.s.size, stock: best.s.stock, basis: t.basis, verdict, deltas: best.deltas, ...(notes.length ? { note: notes.join("; ") } : {}) }
    }
  }
  const pattern = profile.sizes[kind]
  if (pattern) {
    const re = new RegExp(pattern)
    const hit = sizes.find((s) => s.stock > 0 && re.test(s.size.replace(/ = .*/, "").trim()))
    if (hit) return { size: hit.size, stock: hit.stock, basis: "label", verdict: "no data", deltas: {}, note: "matched your size label; no measurements" }
  }
  return { size: null, stock: 0, basis: "none", verdict: "no data", deltas: {} }
}
