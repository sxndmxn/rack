import type { CatalogPiece } from "@micro/recommender/catalog"
import { piecesFromText, toCsv, toJson } from "@micro/recommender/catalog"
import { createDialogController, DialogTitle, DialogTrigger } from "@ui-sdk/react/dialog"
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input"
import { Fragment, type KeyboardEvent, useState } from "react"
import { catalog, clearImport, type Imported, readImport, saveImport } from "../data"
import { Pairs, SheetBar } from "../detail"
import { badgeFor } from "../badge"
import { colorOf, colorOptions, readColor } from "../color"
import { fabricLabel, fabricOf, fabricOptions, type FabricChoice, readFabric } from "../fabric"
import { Filter } from "../filter"
import { cm, METRIC_LABEL, typo } from "../format"
import { Price } from "../price"
import { Sheet } from "../sheet"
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

const clothOf = (piece: CatalogPiece) => fabricOf(piece.fabric, piece.name)
const hueOf = (piece: CatalogPiece) => colorOf(piece.color, piece.name)

// Card contract: a dialog trigger holding an optional image and one span per line (a button allows phrasing content only).
function Card({ piece }: { piece: CatalogPiece }) {
  const badge = badgeFor({ name: piece.name, color: piece.color ?? null, composition: piece.fabric ?? null })
  return (
    <>
      {piece.photo ? <img src={piece.photo} alt="" loading="lazy" draggable={false} /> : null}
      <b translate="no">{piece.brand}</b>
      <span translate="no">{piece.name}</span>
      <span>{[piece.color, piece.size].filter(Boolean).join(" · ") || "--"}</span>
      <span>
        {[LABEL[piece.kind], fabricLabel(clothOf(piece)), piece.acquired].filter(Boolean).join(" · ").toUpperCase()}
      </span>
      {piece.price ? (
        <span>
          <Price now={piece.price} regular={piece.regular ?? piece.price} />
        </span>
      ) : null}
      {badge ? <span>{badge}</span> : null}
      {piece.status !== "owned" ? (
        <span>{piece.status === "check" ? <strong>Check</strong> : <mark>{piece.status}</mark>}</span>
      ) : null}
    </>
  )
}

// The sheet for one catalog piece: everything the Obsidian note holds, without opening Obsidian.
function PieceDetail({
  piece,
  position,
  onStep,
}: {
  piece: CatalogPiece
  position: { index: number; total: number }
  onStep: (by: number) => void
}) {
  const measures = Object.entries(piece.measurements ?? {}).filter(
    (entry): entry is [string, number] => entry[1] !== undefined,
  )
  return (
    <>
      <SheetBar position={position} onStep={onStep} />
      <article>
        <figure>
          {piece.photo ? <img src={piece.photo} alt={`${piece.brand} ${piece.name}`} draggable={false} /> : null}
        </figure>
        <section>
          <hgroup>
            <p translate="no">{piece.brand}</p>
            <DialogTitle translate="no">{piece.name}</DialogTitle>
          </hgroup>
          <hr />
          <Pairs
            pairs={[
              ["Paid", piece.price ? <Price now={piece.price} regular={piece.regular ?? piece.price} /> : "--"],
              ["Size", piece.size ?? "--"],
              [
                "Status",
                piece.status === "check"
                  ? "Check: not confirmed by a later import"
                  : `${piece.status.charAt(0).toUpperCase()}${piece.status.slice(1)}`,
              ],
            ]}
          />
          {piece.notes ? (
            <aside role="note">
              {/* Notes are Markdown text: keep their line breaks, and show "- " list lines as "· ". */}
              {piece.notes.split("\n").map((line, i) => (
                <Fragment key={i}>
                  {i ? <br /> : null}
                  {typo(line.replace(/^- /, "· "))}
                </Fragment>
              ))}
            </aside>
          ) : null}
          {piece.url ? (
            <p>
              <a href={piece.url} target="_blank" rel="noreferrer" aria-label="Open product page (opens in a new tab)">
                Open product page <span aria-hidden="true">↗</span>
              </a>
            </p>
          ) : null}
          <hr />
          <Pairs
            pairs={[
              ["Type", LABEL[piece.kind]],
              ["Color", piece.color ?? "--"],
              ["Fabric", piece.fabric ? typo(piece.fabric) : "--"],
              ["Made in", piece.origin ?? "--"],
              ["Acquired", piece.acquired ?? "--"],
              ["SKU", piece.sku ?? "--"],
              ["Sources", piece.sources.join(", ")],
              ["Tags", piece.tags?.length ? piece.tags.join(", ") : "--"],
            ]}
          />
          {measures.length ? (
            <>
              <hr />
              <Pairs pairs={measures.map(([key, value]) => [`${METRIC_LABEL[key] ?? key}, cm`, cm(value)])} />
            </>
          ) : null}
        </section>
      </article>
    </>
  )
}

function Wardrobe() {
  const [imported, setImported] = useState<Imported | null>(readImport)
  const [kind, setKind] = useState<Kind>(() =>
    readParam(
      "kind",
      KINDS.map((k) => k.value),
    ),
  )
  const [fabric, setFabric] = useState<FabricChoice>(readFabric)
  const [color, setColor] = useState<string>(readColor)
  const [error, setError] = useState<string | null>(null)
  const [sheet] = useState(() => createDialogController<CatalogPiece>())
  // Returned and sold pieces stay in the catalog notes as history, but they are not in the wardrobe.
  const pieces = (imported?.pieces ?? catalog?.pieces ?? []).filter(
    (p) => p.status !== "returned" && p.status !== "sold",
  )
  const shown = pieces.filter(
    (p) =>
      (kind === "all" || p.kind === kind) &&
      (fabric === "all" || clothOf(p) === fabric) &&
      (color === "all" || hueOf(p) === color),
  )
  const options = KINDS.map((k) => ({
    ...k,
    count: k.value === "all" ? pieces.length : pieces.filter((p) => p.kind === k.value).length,
  })).filter((k) => k.value === "all" || k.count)

  const chooseKind = (next: Kind) => {
    setKind(next)
    writeParams({ kind: next })
  }

  const chooseColor = (next: string) => {
    setColor(next)
    writeParams({ color: next })
  }

  const chooseFabric = (next: FabricChoice) => {
    setFabric(next)
    writeParams({ fabric: next })
  }

  const step = (by: number) => {
    const current = sheet.getPayload()
    if (!current) return
    const index = shown.findIndex((p) => p.id === current.id)
    const next = shown[(index + by + shown.length) % shown.length]
    if (next) void sheet.open({ payload: next })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") step(-1)
    if (event.key === "ArrowRight") step(1)
  }

  const importFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const list = piecesFromText(await file.text(), file.name.toLowerCase().endsWith(".csv") ? "csv" : "json")
      const value: Imported = {
        name: file.name,
        pieces: list.map((p, i) => ({ id: `${i}-${p.brand}-${p.name}`, ...p })),
      }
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
        <Filter label="Kind" options={options} value={kind} onValueChange={chooseKind} />
        <Filter
          label="Fabric"
          options={fabricOptions(pieces.map(clothOf))}
          value={fabric}
          onValueChange={chooseFabric}
        />
        <Filter label="Color" options={colorOptions(pieces.map(hueOf))} value={color} onValueChange={chooseColor} />
        <menu aria-label="Catalog file">
          <li>
            <FileInput accept={[".json", ".csv"]} onValueChange={(files) => void importFile(files[0])}>
              <FileInputTrigger>Import…</FileInputTrigger>
            </FileInput>
          </li>
          <li>
            <a href={download("application/json", toJson(pieces))} download="wardrobe.json">
              Export JSON
            </a>
          </li>
          <li>
            <a href={download("text/csv", toCsv(pieces))} download="wardrobe.csv">
              Export CSV
            </a>
          </li>
          {imported ? (
            <li>
              <button type="button" onClick={showCatalog}>
                Show your catalog
              </button>
            </li>
          ) : null}
        </menu>
        <p>
          {imported
            ? `Showing ${imported.name}, imported in this browser.`
            : catalog
              ? "Your wardrobe notes. Update them with: just rack refresh"
              : "No catalog yet. Run: just rack catalog import all --write, then just rack catalog build"}
        </p>
        {error ? <p role="alert">{error}</p> : null}
      </search>
      <main id="content" tabIndex={-1}>
        {shown.length ? (
          <ul>
            {shown.map((piece) => (
              <li key={piece.id}>
                <DialogTrigger controller={sheet} payload={piece}>
                  <Card piece={piece} />
                </DialogTrigger>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing in this view.</p>
        )}
      </main>
      <Sheet<CatalogPiece> controller={sheet} onKeyDown={onKeyDown}>
        {(piece) =>
          piece ? (
            <PieceDetail
              piece={piece}
              position={{ index: shown.findIndex((p) => p.id === piece.id), total: shown.length }}
              onStep={step}
            />
          ) : null
        }
      </Sheet>
    </>
  )
}

export { Wardrobe }
