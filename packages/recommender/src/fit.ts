// Picks the best size of a piece from SSENSE's per-size flat measurements.
// Basis, in order: your garment for that kind, your tee for tops, your body plus ease, then your size labels.

import type { Kind } from "./classify.ts"
import { METRICS, type Measures, type Metric, type Profile } from "./profile.ts"
import type { SizeRow } from "./ssense.ts"

type Verdict = "fits" | "tight" | "loose" | "check" | "no data"
type Fit = {
  size: string | null
  stock: number
  basis: "garment" | "tee" | "body" | "label" | "none"
  verdict: Verdict
  deltas: Measures
  note?: string
}

// Circumference ease (cm) each kind adds over the body, and shoulder room. Override in profile.ease.
const EASE: Partial<Record<Kind, Measures>> = {
  bottom: { waist: 2 },
  tee: { chest: 12, shoulder: 2 },
  shirt: { chest: 14, shoulder: 2 },
  knit: { chest: 16, shoulder: 2 },
  outer: { chest: 22, shoulder: 4 },
}

const PRIMARY: Partial<Record<Kind, Metric>> = {
  bottom: "waist",
  dress: "chest",
  jumpsuit: "chest",
  bodysuit: "chest",
  tee: "chest",
  shirt: "chest",
  knit: "chest",
  outer: "chest",
}
// Fit metrics choose the size. The rest (inseam, hem, length, sleeve) are the cut: reported, never used to choose.
const FIT: Partial<Record<Kind, Metric[]>> = {
  bottom: ["waist", "rise"],
  dress: ["chest", "shoulder"],
  jumpsuit: ["chest", "shoulder"],
  bodysuit: ["chest", "shoulder"],
  tee: ["chest", "shoulder"],
  shirt: ["chest", "shoulder"],
  knit: ["chest", "shoulder"],
  outer: ["chest", "shoulder"],
}
// Room (cm, flat) a top of each kind needs over your tee: a jacket goes over it.
const OVER_TEE: Partial<Record<Kind, number>> = { shirt: 2, knit: 3, outer: 5 }

type Target = { ref: Measures; tolerance: number; basis: Fit["basis"] }

function target(profile: Profile, kind: Kind): Target | null {
  const own = profile.garment[kind]
  if (own) return { ref: strip(own), tolerance: own.tolerance ?? 2, basis: "garment" }
  const tee = profile.garment.tee
  const chestRoom = OVER_TEE[kind]
  if (tee && chestRoom !== undefined && (tee.chest !== undefined || tee.shoulder !== undefined)) {
    return {
      ref: {
        ...(tee.chest === undefined ? {} : { chest: tee.chest + chestRoom }),
        ...(tee.shoulder === undefined ? {} : { shoulder: tee.shoulder }),
      },
      tolerance: (tee.tolerance ?? 2) + 1,
      basis: "tee",
    }
  }
  const body = profile.body
  if (!body || (!EASE[kind] && !profile.ease?.[kind])) return null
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

const signed = (d: number) => `${d > 0 ? "+" : ""}${d}`

const clean = (size: string) => size.replace(/ = .*/, "").trim()

const labels = (profile: Profile, kind: Kind): RegExp[] => {
  const value =
    profile.sizes[kind] ?? (["dress", "jumpsuit", "bodysuit"].includes(kind) ? profile.sizes.tee : undefined)
  return (value === undefined ? [] : Array.isArray(value) ? value : [value]).map((re) => new RegExp(re))
}

// An elastic or drawstring waist is measured relaxed, so its waist number says little about fit.
const elasticWaist = (facts: { summary?: string | null; features?: string[] }) =>
  /elasticized|elasticated|drawstring|elastic waist/i.test([facts.summary, ...(facts.features ?? [])].join(" "))

function bestFit(sizes: SizeRow[], kind: Kind, profile: Profile, options: { elastic?: boolean } = {}): Fit {
  const t = target(profile, kind)
  const fitMetrics = (FIT[kind] ?? []).filter((m) => !(options.elastic && m === "waist"))
  const measured = sizes.filter((s) => fitMetrics.some((m) => s.m[m] !== undefined))
  const usable = t && fitMetrics.some((m) => t.ref[m] !== undefined) && (!options.elastic || kind !== "bottom")
  if (t && usable && measured.length) {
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
        if (!fitMetrics.includes(metric)) continue
        const w = metric === primary ? 2 : 1
        sum += Math.abs(d) * w
        weight += w
      }
      return { s, deltas, score: weight ? sum / weight : Number.POSITIVE_INFINITY }
    })
    const inStock = scored.filter((x) => x.s.stock > 0).toSorted((a, b) => a.score - b.score)
    const best = inStock[0]
    const overall = scored.toSorted((a, b) => a.score - b.score)[0]
    if (best && Number.isFinite(best.score)) {
      const fitDeltas = (Object.entries(best.deltas) as [Metric, number][]).filter(([m]) => fitMetrics.includes(m))
      const off = fitDeltas.filter(([, d]) => Math.abs(d) > t.tolerance)
      const p = primary ? best.deltas[primary] : undefined
      const verdict: Verdict = !off.length
        ? "fits"
        : p !== undefined && p < -t.tolerance
          ? "tight"
          : p !== undefined && p > t.tolerance
            ? "loose"
            : "check"
      const cut = (Object.entries(best.deltas) as [Metric, number][]).filter(
        ([m, d]) => !fitMetrics.includes(m) && Math.abs(d) >= 5,
      )
      const notes = [
        verdict === "check" ? `check ${off.map(([m, d]) => `${m} ${signed(d)}`).join(", ")}` : null,
        cut.length ? `cut: ${cut.map(([m, d]) => `${m.replace("_", " ")} ${signed(d)}`).join(", ")}` : null,
        overall && overall.score < best.score && overall.s.stock === 0
          ? `${overall.s.size} fits better but is sold out`
          : null,
        t.basis === "tee"
          ? best.deltas.chest === undefined
            ? "compared with the shoulder width of your tee"
            : `compared with your tee plus ${OVER_TEE[kind]} cm at the chest`
          : null,
        t.basis === "body" ? "from body measurements plus ease" : null,
      ].filter(Boolean)
      const patterns = labels(profile, kind)
      if (patterns.length && !patterns.some((re) => re.test(clean(best.s.size))))
        notes.unshift(`${best.s.size} is outside your usual sizes: this piece runs large or small`)
      return {
        size: best.s.size,
        stock: best.s.stock,
        basis: t.basis,
        verdict,
        deltas: best.deltas,
        ...(notes.length ? { note: notes.join("; ") } : {}),
      }
    }
  }
  for (const re of labels(profile, kind)) {
    const hit = sizes.find((s) => s.stock > 0 && re.test(clean(s.size)))
    const why =
      options.elastic && kind === "bottom"
        ? "elastic waist: matched your size label"
        : "matched your size label; no measurements"
    if (hit) return { size: hit.size, stock: hit.stock, basis: "label", verdict: "no data", deltas: {}, note: why }
  }
  return { size: null, stock: 0, basis: "none", verdict: "no data", deltas: {} }
}

export { bestFit, elasticWaist, labels }
