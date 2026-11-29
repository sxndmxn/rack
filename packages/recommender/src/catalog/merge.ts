// Finds the same piece across sources and merges it. Each merge is reported; nothing is dropped silently.

import { garment } from "../classify.ts"
import { brandKey, colorMatch, nameTokens, type Piece, sizeKey } from "./piece.ts"

// Earlier sources win a field: an order knows the exact name, SKU, size and price.
const RANK = ["ssense-order", "old-app", "wardrobe.md"]
const rank = (p: Piece) => Math.min(...p.sources.map((s) => (RANK.includes(s) ? RANK.indexOf(s) : RANK.length)))

const MODEL = /\b(\d{3}v?(?:_n)?|xt 6|1801gd|019|2023m|2021m)\b/i

const sameBrand = (a: Piece, b: Piece) => {
  const ka = brandKey(a.brand)
  const kb = brandKey(b.brand)
  return ka === kb || ka.startsWith(kb) || kb.startsWith(ka)
}

const sameKind = (a: Piece, b: Piece) => {
  if (a.kind !== b.kind && a.kind !== "accessory" && b.kind !== "accessory") return false
  const ga = garment(a.name)
  const gb = garment(b.name)
  return !ga || !gb || ga === gb
}

function same(a: Piece, b: Piece): boolean {
  if (!sameBrand(a, b) || !sameKind(a, b) || !colorMatch(a.color, b.color)) return false
  const sa = sizeKey(a.size)
  const sb = sizeKey(b.size)
  if (sa && sb && sa !== sb) return false
  const ma = `${a.name} ${(a.tags ?? []).join(" ")}`.match(MODEL)?.[1]?.toLowerCase()
  const mb = `${b.name} ${(b.tags ?? []).join(" ")}`.match(MODEL)?.[1]?.toLowerCase()
  if (ma && mb) return ma.replace(/_n$/, "") === mb.replace(/_n$/, "")
  // Every distinctive word of the shorter name must be in the longer one ("Level" ⊂ "DRKSHDW Level").
  const ta = nameTokens(a)
  const tb = nameTokens(b)
  const [small, large] = ta.size <= tb.size ? [ta, tb] : [tb, ta]
  if (!small.size) return large.size === 0
  return [...small].every((t) => large.has(t))
}

function combine(group: Piece[]): Piece {
  const sorted = [...group].sort((a, b) => rank(a) - rank(b))
  const merged: Piece = { ...(sorted[0] as Piece) }
  for (const p of sorted.slice(1)) {
    for (const [k, v] of Object.entries(p) as [keyof Piece, Piece[keyof Piece]][]) {
      if (merged[k] === undefined && v !== undefined) (merged as Record<string, unknown>)[k] = v
    }
  }
  merged.sources = [...new Set(group.flatMap((p) => p.sources))]
  merged.tags = [...new Set(group.flatMap((p) => p.tags ?? []))]
  if (!merged.tags.length) delete merged.tags
  const notes = [...new Set(group.map((p) => p.notes).filter(Boolean))].join("\n\n")
  if (notes) merged.notes = notes
  else delete merged.notes
  return merged
}

type MergeReport = { pieces: Piece[]; merged: { into: string; from: string[] }[]; unconfirmed: Piece[] }

function mergeAll(pieces: Piece[]): MergeReport {
  const groups: Piece[][] = []
  for (const p of [...pieces].sort((a, b) => rank(a) - rank(b))) {
    const group = groups.find((g) => g.some((q) => same(p, q) && !q.sources.every((s) => p.sources.includes(s))))
    if (group) group.push(p)
    else groups.push([p])
  }
  // Second pass: the old app renamed pieces ("Basic tees" became "1801GD Garment Dye Tee"). Fold each piece only the
  // old app lists into the closest group with the same brand, kind and color.
  const oldOnly = (g: Piece[]) => g.every((p) => p.sources.every((s) => s === "old-app"))
  for (const group of groups.filter(oldOnly)) {
    const p = group[0] as Piece
    const score = (g: Piece[]) => {
      const q = g[0] as Piece
      const shared = [...nameTokens(p)].filter((t) => nameTokens(q).has(t)).length
      const digits = (p.name.match(/\d{2}/)?.[0] ?? "x") === (q.name.match(/\d{2}/)?.[0] ?? "y") ? 1 : 0
      return shared + digits
    }
    const targets = groups
      .filter((g) => g !== group && !g.some((q) => q.sources.includes("old-app")))
      .filter((g) => g.some((q) => sameBrand(p, q) && sameKind(p, q) && q.color && colorMatch(p.color, q.color)))
      .sort((a, b) => score(b) - score(a))
    const target = targets[0]
    if (target) {
      // When both names are specific and different ("Temple" against "Porterville"), the old app guessed the model:
      // keep its name as a tag and drop its link, photo and description, which describe that other model.
      const theirs = nameTokens(target[0] as Piece)
      const ours = nameTokens(p)
      const squash = (x: Piece) => [...nameTokens(x)].join("")
      const conflict =
        theirs.size > 0 &&
        ours.size > 0 &&
        ![...ours].every((t) => theirs.has(t)) &&
        ![...theirs].every((t) => ours.has(t)) &&
        squash(p) !== squash(target[0] as Piece)
      if (conflict) {
        for (const q of group) {
          delete q.url
          delete q.photo
          delete q.notes
          q.tags = [...(q.tags ?? []), `old app: ${q.name}`]
          q.name = (target[0] as Piece).name
        }
      }
      for (const q of group) q.brand = (target[0] as Piece).brand
      target.push(...group)
      group.length = 0
    }
  }
  for (let i = groups.length - 1; i >= 0; i--) if (!groups[i]?.length) groups.splice(i, 1)
  const merged = groups
    .filter((g) => g.length > 1)
    .map((g) => ({
      into: `${g[0]?.brand} ${g[0]?.name}`,
      from: g.slice(1).map((p) => `${p.sources.join("+")}: ${p.brand} ${p.name}${p.color ? ` (${p.color})` : ""}`),
    }))
  const out = groups.map(combine)
  // When other sources exist (wardrobe.md, the old app, an export), an order item none of them lists may have been
  // returned: mark it for a check. With orders as the only source, SSENSE's own returns already settle it.
  const otherSources = out.some((p) => p.sources.some((s) => s !== "ssense-order"))
  const unconfirmed = otherSources
    ? out.filter((p) => p.status === "owned" && p.sources.length === 1 && p.sources[0] === "ssense-order")
    : []
  for (const p of unconfirmed) p.status = "check"
  return { pieces: out, merged, unconfirmed }
}

export { same, type MergeReport, mergeAll }
