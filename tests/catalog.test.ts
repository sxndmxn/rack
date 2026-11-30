import { expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { piecesFromText } from "../packages/recommender/src/catalog/exchange.ts"
import { readCatalog, writeCatalog } from "../packages/recommender/src/catalog/notes.ts"
import { piece } from "../packages/recommender/src/catalog/piece.ts"

const garment = { brand: "Sample", name: "Shirt" }

function withNotes(check: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "rack-notes-"))
  try {
    check(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test("a confirmed return updates the owned note and keeps its body", () => {
  withNotes((dir) => {
    writeCatalog(dir, [{ piece: piece({ ...garment, notes: "My note", sources: ["ssense-order"] }) }])
    writeCatalog(dir, [{ piece: piece({ ...garment, status: "returned", sources: ["ssense-order"] }) }])
    expect(readCatalog(dir)[0]?.piece).toMatchObject({ status: "returned", notes: "My note" })
  })
})

test("a Windows note keeps quoted commas in its list", () => {
  withNotes((dir) => {
    writeFileSync(join(dir, "sample.md"), "---\r\nbrand: Sample\r\nname: Top\r\ntags: ['a, b', c]\r\n---\r\nBody")
    expect(readCatalog(dir)[0]?.piece.tags).toEqual(["a, b", "c"])
  })
})

test("catalog imports report the row and the invalid field", () => {
  for (const [field, value] of Object.entries({
    url: "mailto:sample@example.com",
    photo: "/other.jpg",
    measurements: [],
  })) {
    expect(() => piecesFromText(JSON.stringify([{ ...garment, [field]: value }]), "json")).toThrow(
      new RegExp(`1.*${field}`),
    )
  }
  expect(() => piecesFromText("[null]", "json")).toThrow(/1.*brand/)
  expect(() => piecesFromText("brand,name,price\nSample,Shirt,infinite", "csv")).toThrow(/1.*price/)
  expect(() => piecesFromText("brand,name,measurements\nSample,Shirt,broken", "csv")).toThrow(/1.*measurements/)
})

test("a spreadsheet byte order mark leaves the brand column readable", () => {
  expect(() => piecesFromText("\uFEFFbrand,name\r\nSample,Shirt", "csv")).not.toThrow()
})
