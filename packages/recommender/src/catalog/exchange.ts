// Catalog exports and imports as text, shared by the CLI and Rack. Browser-safe: no Node modules.

import { KINDS } from "../classify.ts"
import { parseCsv, toCsv } from "./csv.ts"
import { FIELDS, piece, type Piece } from "./piece.ts"

type CatalogPiece = Piece & { id: string }
type CatalogFile = { builtAt?: string; pieces: CatalogPiece[] }

const toJson = (pieces: Piece[]): string => `${JSON.stringify({ pieces }, null, 2)}\n`

function webUrl(value: string | undefined, photo = false): string | undefined {
  if (!value) return undefined
  try {
    if (photo && value.startsWith("/data/photos/")) {
      const local = new URL(value, "https://rack.local")
      if (local.pathname.startsWith("/data/photos/")) return local.pathname + local.search + local.hash
      return undefined
    }
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined
  } catch {
    return undefined
  }
}

const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v)

function importedPiece(raw: unknown, index: number): Piece {
  const invalid = (key: string) => new Error(`Piece ${index + 1} has an invalid ${key}.`)
  if (
    !record(raw) ||
    typeof raw.brand !== "string" ||
    !raw.brand.trim() ||
    typeof raw.name !== "string" ||
    !raw.name.trim()
  )
    throw invalid("brand or name")
  const out = piece({ brand: raw.brand.trim(), name: raw.name.trim() })
  for (const k of [...FIELDS, "notes"] as const) {
    const v = raw[k]
    if (v == null || v === "" || k === "brand" || k === "name") continue
    if (k === "regular" || k === "price") {
      const n = typeof v === "string" && v.trim() ? Number(v) : v
      if (typeof n !== "number" || !Number.isFinite(n)) throw invalid(k)
      out[k] = n
    } else if (k === "measurements") {
      if (
        !record(v) ||
        !Object.entries(v).every(([key, cm]) => key.trim() !== "" && typeof cm === "number" && Number.isFinite(cm))
      )
        throw invalid(k)
      out[k] = v as Record<string, number>
    } else if (k === "tags" || k === "sources") {
      if (!Array.isArray(v) || !v.every((item) => typeof item === "string")) throw invalid(k)
      out[k] = v
    } else if (k === "url" || k === "photo") {
      const url = typeof v === "string" ? webUrl(v, k === "photo") : undefined
      if (!url) throw invalid(k)
      out[k] = url
    } else if (k === "kind") {
      const kind = KINDS.find((option) => v === option)
      if (!kind) throw invalid(k)
      out.kind = kind
    } else if (k === "status") {
      if (v !== "owned" && v !== "returned" && v !== "sold" && v !== "check") throw invalid(k)
      out.status = v
    } else {
      if (typeof v !== "string") throw invalid(k)
      out[k] = v
    }
  }
  return out
}

// Validate every row before the caller replaces its catalog.
function piecesFromText(text: string, format: "json" | "csv"): Piece[] {
  if (format === "json") {
    const data: unknown = JSON.parse(text.replace(/^\uFEFF/, ""))
    const list: unknown = record(data) ? data.pieces : data
    if (!Array.isArray(list)) throw new Error('The JSON file has no "pieces" list.')
    return list.map(importedPiece)
  }
  const [header, ...rows] = parseCsv(text)
  if (!header?.includes("brand") || !header.includes("name"))
    throw new Error('The CSV file needs "brand" and "name" columns.')
  return rows
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row, index) => {
      const fields: Record<string, unknown> = Object.fromEntries(header.map((key, i) => [key, row[i] ?? ""]))
      for (const key of ["sources", "tags"]) {
        const cell = fields[key]
        if (typeof cell === "string")
          fields[key] = cell
            .split(";")
            .map((s) => s.trim())
            .filter(Boolean)
      }
      if (typeof fields.measurements === "string" && fields.measurements) {
        try {
          fields.measurements = JSON.parse(fields.measurements)
          if (!record(fields.measurements)) throw new Error()
        } catch {
          throw new Error(`Piece ${index + 1} has invalid measurements. Use a JSON object with numeric values.`)
        }
      }
      return importedPiece(fields, index)
    })
}

export { type CatalogPiece, type CatalogFile, toCsv, toJson, piecesFromText, webUrl }
