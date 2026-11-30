// RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes.

import { FIELDS, type Piece } from "./piece.ts"

const COLUMNS = [...FIELDS, "notes"] as const

const cell = (v: unknown): string => {
  const s = v == null ? "" : Array.isArray(v) ? v.join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const toCsv = (pieces: Piece[]): string =>
  [COLUMNS.join(","), ...pieces.map((p) => COLUMNS.map((c) => cell(p[c])).join(","))].join("\n") + "\n"

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false
  for (let i = text.startsWith("\uFEFF") ? 1 : 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ",") {
      row.push(field)
      field = ""
    } else if (c === "\n") {
      row.push(field)
      rows.push(row)
      row = []
      field = ""
    } else if (c !== "\r") field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

export { toCsv, parseCsv }
