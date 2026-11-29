// Reads and writes the catalog: one Obsidian note per piece, fields in YAML frontmatter, your notes in the body.
// The YAML is a small subset: scalars, lists and one nested map (measurements). Obsidian reads it as properties.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { KINDS, type Kind } from "../classify.ts"
import { FIELDS, fileName, type Piece, type Status } from "./piece.ts"

const scalar = (v: string | number): string => (typeof v === "number" ? String(v) : JSON.stringify(v))

function toNote(p: Piece, body: string): string {
  const lines = ["---"]
  for (const key of FIELDS) {
    const value = p[key]
    if (value === undefined || value === "" || (Array.isArray(value) && !value.length)) continue
    if (key === "measurements") {
      const entries = Object.entries(value as Record<string, number>)
      if (!entries.length) continue
      lines.push("measurements:", ...entries.map(([m, cm]) => `  ${m}: ${cm}`))
    } else if (Array.isArray(value)) {
      lines.push(`${key}:`, ...value.map((v) => `  - ${scalar(v)}`))
    } else {
      lines.push(`${key}: ${scalar(value as string | number)}`)
    }
  }
  lines.push("---", "")
  return `${lines.join("\n")}${body.trim() ? `${body.trim()}\n` : ""}`
}

const parseScalar = (raw: string): string | number => {
  const v = raw.trim()
  if (v.startsWith('"')) return JSON.parse(v) as string
  if (v.startsWith("'")) return v.slice(1, -1).replace(/''/g, "'")
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  return v
}

function fromNote(text: string): { fields: Record<string, unknown>; body: string } {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) return { fields: {}, body: text }
  const fields: Record<string, unknown> = {}
  let current: string | null = null
  for (const line of (m[1] ?? "").split("\n")) {
    const top = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (top) {
      const [, key = "", rest = ""] = top
      current = key
      if (rest === "") fields[key] = undefined
      else if (rest.startsWith("[") && rest.endsWith("]"))
        fields[key] = rest
          .slice(1, -1)
          .split(",")
          .map((s) => parseScalar(s))
          .filter((s) => s !== "")
      else fields[key] = parseScalar(rest)
      continue
    }
    if (!current) continue
    const item = line.match(/^\s+-\s+(.*)$/)
    if (item) {
      const list = Array.isArray(fields[current]) ? (fields[current] as unknown[]) : []
      list.push(parseScalar(item[1] ?? ""))
      fields[current] = list
      continue
    }
    const nested = line.match(/^\s+([\w-]+):\s*(.+)$/)
    if (nested) {
      const map = (
        fields[current] && typeof fields[current] === "object" && !Array.isArray(fields[current]) ? fields[current] : {}
      ) as Record<string, unknown>
      map[nested[1] ?? ""] = parseScalar(nested[2] ?? "")
      fields[current] = map
    }
  }
  return { fields, body: m[2] ?? "" }
}

const STATUSES: Status[] = ["owned", "returned", "sold", "check"]

function pieceOf(fields: Record<string, unknown>, body: string): Piece | null {
  const str = (k: string) =>
    typeof fields[k] === "string" || typeof fields[k] === "number" ? String(fields[k]) : undefined
  const num = (k: string) => (typeof fields[k] === "number" ? (fields[k] as number) : undefined)
  const list = (k: string) => (Array.isArray(fields[k]) ? (fields[k] as unknown[]).map(String) : undefined)
  const brand = str("brand")
  const name = str("name")
  if (!brand || !name) return null
  const kind = str("kind")
  const status = str("status")
  const p: Piece = {
    brand,
    name,
    kind: KINDS.includes(kind as Kind) ? (kind as Kind) : "tee",
    sources: list("sources") ?? [],
    status: STATUSES.includes(status as Status) ? (status as Status) : "owned",
  }
  for (const k of ["color", "colorHex", "size", "fabric", "origin", "acquired", "sku", "url", "photo"] as const) {
    const v = str(k)
    if (v) p[k] = v
  }
  for (const k of ["price", "regular"] as const) {
    const v = num(k)
    if (v !== undefined) p[k] = v
  }
  const tags = list("tags")
  if (tags?.length) p.tags = tags
  if (fields.measurements && typeof fields.measurements === "object")
    p.measurements = fields.measurements as NonNullable<Piece["measurements"]>
  if (body.trim()) p.notes = body.trim()
  return p
}

type Entry = { file: string; piece: Piece; body: string }

function readCatalog(dir: string): Entry[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .flatMap((file) => {
      const { fields, body } = fromNote(readFileSync(join(dir, file), "utf8"))
      const piece = pieceOf(fields, body)
      return piece ? [{ file, piece, body }] : []
    })
}

// Writes each piece to its note. A note that exists keeps its body and every field it already has;
// missing fields and new sources are added.
function writeCatalog(
  dir: string,
  pieces: { file?: string; piece: Piece }[],
): { created: string[]; updated: string[] } {
  mkdirSync(dir, { recursive: true })
  const existing = new Map(readCatalog(dir).map((e) => [e.file, e]))
  const created: string[] = []
  const updated: string[] = []
  for (const { file: target, piece: p } of pieces) {
    const file = target ?? `${fileName(p)}.md`
    const old = existing.get(file)
    const { notes, ...fields } = p
    if (old) {
      const merged: Piece = { ...fields, ...dropEmpty(old.piece) }
      merged.sources = [...new Set([...(old.piece.sources ?? []), ...p.sources])]
      // "check" means the import could not tell; a later import that can (owned or returned) settles it.
      if (old.piece.status === "check" && p.status !== "check") merged.status = p.status
      writeFileSync(join(dir, file), toNote(merged, old.body))
      updated.push(file)
    } else {
      writeFileSync(join(dir, file), toNote(fields, notes ? `${notes}\n` : ""))
      created.push(file)
    }
  }
  return { created, updated }
}

const dropEmpty = (p: Piece): Partial<Piece> =>
  Object.fromEntries(
    Object.entries(p).filter(
      ([k, v]) => k !== "notes" && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length),
    ),
  )

export { toNote, fromNote, pieceOf, type Entry, readCatalog, writeCatalog }
