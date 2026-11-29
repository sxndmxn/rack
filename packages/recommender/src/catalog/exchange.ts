// Catalog exports and imports as text, shared by the CLI and Rack. Browser-safe: no Node modules.

import { parseCsv, toCsv } from "./csv.ts"
import { FIELDS, piece, type Piece } from "./piece.ts"

type CatalogPiece = Piece & { id: string }
type CatalogFile = { builtAt?: string; pieces: CatalogPiece[] }

const toJson = (pieces: Piece[]): string => `${JSON.stringify({ pieces }, null, 2)}\n`

// Reads a JSON or CSV export. Throws with a reason a person can act on.
function piecesFromText(text: string, format: "json" | "csv"): Piece[] {
  if (format === "json") {
    const data = JSON.parse(text) as { pieces?: unknown } | unknown[]
    const list = Array.isArray(data) ? data : data.pieces
    if (!Array.isArray(list)) throw new Error('The JSON file has no "pieces" list.')
    return list.map((raw, i) => {
      const p = raw as Partial<Piece>
      if (!p.brand || !p.name) throw new Error(`Piece ${i + 1} has no brand or name.`)
      return piece(p as Partial<Piece> & Pick<Piece, "brand" | "name">)
    })
  }
  const [header, ...rows] = parseCsv(text)
  if (!header?.includes("brand") || !header.includes("name"))
    throw new Error('The CSV file needs "brand" and "name" columns.')
  return rows
    .filter((row) => row.some((cell) => cell.trim()))
    .map((row) => {
      const get = (k: string) => row[header.indexOf(k)] ?? ""
      const fields: Record<string, unknown> = {}
      for (const k of [...FIELDS, "notes"]) {
        const v = get(k)
        if (!v) continue
        if (k === "price" || k === "regular") fields[k] = Number(v)
        else if (k === "tags" || k === "sources")
          fields[k] = v
            .split(";")
            .map((s) => s.trim())
            .filter(Boolean)
        else if (k === "measurements") fields[k] = JSON.parse(v)
        else fields[k] = v
      }
      return piece(fields as Partial<Piece> & Pick<Piece, "brand" | "name">)
    })
}

export { type CatalogPiece, type CatalogFile, toCsv, toJson, piecesFromText }
