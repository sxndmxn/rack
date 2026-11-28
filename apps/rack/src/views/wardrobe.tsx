import type { CatalogPiece } from "@micro/recommender/catalog"
import { piecesFromText, toCsv, toJson } from "@micro/recommender/catalog"
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input"
import { type ReactNode, useState } from "react"
import { catalog, clearImport, type Imported, readImport, saveImport } from "../data"
import { Filter } from "../filter"
import { Price } from "../price"
import { readParam, writeParams } from "../url"

type Kind = "all" | CatalogPiece["kind"]

const KINDS: { value: Kind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "bottom", label: "Bottoms" },
  { value: "tee", label: "Tees" },
  { value: "shirt", label: "Shirts" },
  { value: "knit", label: "Knits" },
  { value: "outer", label: "Outerwear" },
  { value: "shoe", label: "Shoes" },
  { value: "accessory", label: "Accessories" },
]

const LABEL: Record<CatalogPiece["kind"], string> = {
  bottom: "Bottom",
  tee: "Tee",
  shirt: "Shirt",
  knit: "Knit",
  outer: "Outerwear",
  shoe: "Shoes",
  accessory: "Accessory",
}

const download = (type: string, text: string) => `data:${type};charset=utf-8,${encodeURIComponent(text)}`

// Card contract, read-only: an article holding an optional image and one span per line.
function Piece({ piece }: { piece: CatalogPiece }) {
  return (
    <article>
      {piece.photo ? <img src={piece.photo} alt="" loading="lazy" draggable={false} /> : null}
      <b translate="no">{piece.brand}</b>
      <span translate="no">{piece.name}</span>
      <span>{[piece.color, piece.size].filter(Boolean).join(" · ") || "--"}</span>
      <span>{[LABEL[piece.kind], piece.acquired].filter(Boolean).join(" · ").toUpperCase()}</span>
      {piece.price ? (
        <span>
          <Price now={piece.price} regular={piece.regular ?? piece.price} />
        </span>
      ) : null}
      {piece.status !== "owned" ? (
        <span>{piece.status === "check" ? <strong>Check</strong> : <mark>{piece.status}</mark>}</span>
      ) : null}
    </article>
  )
}

function Wardrobe({ switcher }: { switcher: ReactNode }) {
  const [imported, setImported] = useState<Imported | null>(readImport)
  const [kind, setKind] = useState<Kind>(() => readParam("kind", KINDS.map((k) => k.value)))
  const [error, setError] = useState<string | null>(null)
  // Returned and sold pieces stay in the catalog notes as history, but they are not in the wardrobe.
  const pieces = (imported?.pieces ?? catalog?.pieces ?? []).filter((p) => p.status !== "returned" && p.status !== "sold")
  const shown = pieces.filter((p) => kind === "all" || p.kind === kind)
  const options = KINDS.map((k) => ({
    ...k,
    count: k.value === "all" ? pieces.length : pieces.filter((p) => p.kind === k.value).length,
  })).filter((k) => k.value === "all" || k.count)

  const chooseKind = (next: Kind) => {
    setKind(next)
    writeParams({ kind: next })
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const list = piecesFromText(await file.text(), file.name.toLowerCase().endsWith(".csv") ? "csv" : "json")
      const value: Imported = { name: file.name, pieces: list.map((p, i) => ({ id: `${i}-${p.brand}-${p.name}`, ...p })) }
      saveImport(value)
      setImported(value)
      setError(null)
    } catch (e) {
      setError(`Could not read ${file.name}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const showCatalog = () => {
    clearImport()
    setImported(null)
  }

  return (
    <>
      <search>
        {switcher}
        <Filter label="Kind" options={options} value={kind} onValueChange={chooseKind} />
        <FileInput accept={[".json", ".csv"]} onValueChange={(files) => void importFile(files[0])}>
          <FileInputTrigger>Import…</FileInputTrigger>
        </FileInput>
        <a href={download("application/json", toJson(pieces))} download="wardrobe.json">
          Export JSON
        </a>
        <a href={download("text/csv", toCsv(pieces))} download="wardrobe.csv">
          Export CSV
        </a>
        {imported ? (
          <button type="button" onClick={showCatalog}>
            Show your catalog
          </button>
        ) : null}
        <p>
          {imported
            ? `Showing ${imported.name}, imported in this browser.`
            : catalog
              ? "Your Obsidian catalog. Update it with: just rack catalog build"
              : "No catalog yet. Run: just rack catalog import all --write, then just rack catalog build"}
        </p>
        {error ? <p role="alert">{error}</p> : null}
      </search>
      <main id="content" tabIndex={-1}>
        {shown.length ? (
          <ul>
            {shown.map((piece) => (
              <li key={piece.id}>
                <Piece piece={piece} />
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing in this view.</p>
        )}
      </main>
    </>
  )
}

export { Wardrobe }
