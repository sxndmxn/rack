import { useEffect } from "react"
import { Action, Gallery, Grid, KeyValue, Rule, SheetClose, SheetTitle, type Row } from "@micro/ui"
import {
  cm,
  delta,
  discount,
  imageAt,
  METRIC_LABEL,
  metricsOf,
  money,
  pickRow,
  refFor,
  sizeLabel,
  sizeWithConversion,
  stockLabel,
  typeLabel,
  typo,
} from "./format"
import type { Data, Item, SizeRow } from "./types"
import { writeUrl } from "./url"

type DetailProps = {
  item: Item
  data: Data
  position: { index: number; total: number }
  onStep: (by: number) => void
}

const pad = (n: number) => String(n).padStart(2, "0")

const sizeNumber = (size: string) => Number.parseFloat(size.replace(/^[^\d]*/, ""))

// SSENSE lists half sizes out of order (IT 42 before IT 41.5), so sort when every size is a number.
const bySize = (sizes: SizeRow[]) =>
  sizes.every((row) => !Number.isNaN(sizeNumber(row.size)) && !row.size.includes("x"))
    ? [...sizes].sort((a, b) => sizeNumber(a.size) - sizeNumber(b.size))
    : sizes

function Measurements({ item, data }: { item: Item; data: Data }) {
  const metrics = metricsOf(item.sizes)
  const ref = metrics.length ? refFor(data, item) : undefined
  const pick = pickRow(item)
  const columns = [
    { key: "size", label: "Size" },
    ...metrics.map((key) => ({ key, label: METRIC_LABEL[key] ?? key })),
    { key: "stock", label: "Stock" },
  ]
  const rows: Row[] = bySize(item.sizes).map((row) => ({
    key: row.size,
    mark: row.size === item.size ? "pick" : undefined,
    muted: row.stock === 0,
    cells: {
      size: sizeLabel(row.size),
      ...Object.fromEntries(metrics.map((key) => [key, cm(row.m[key])])),
      stock: row.stock === 0 ? "--" : String(row.stock),
    },
  }))
  if (ref) {
    rows.push({
      key: "ref",
      mark: "ref",
      cells: {
        size: "Yours",
        ...Object.fromEntries(metrics.map((key) => [key, ref.compare.includes(key) ? cm(ref.m[key]) : ""])),
        stock: "",
      },
    })
    if (pick) {
      rows.push({
        key: "delta",
        mark: "delta",
        cells: {
          size: `${sizeLabel(item.size)} vs yours`,
          ...Object.fromEntries(metrics.map((key) => [key, ref.compare.includes(key) ? delta(pick.m[key], ref.m[key]) : ""])),
          stock: "",
        },
      })
    }
  }
  return (
    <>
      <Grid caption={metrics.length ? "Measurements, cm, laid flat" : "Stock"} columns={columns} rows={rows} />
      {metrics.length ? null : <p data-m="muted">SSENSE lists no measurements for this piece.</p>}
      {ref ? (
        <p data-m="muted">
          Yours = your {ref.label}. {ref.source}
        </p>
      ) : null}
    </>
  )
}

function Detail({ item, data, position, onStep }: DetailProps) {
  useEffect(() => {
    document.title = `${item.brand} ${item.name} · Rack`
    writeUrl({ piece: item.sku })
    return () => {
      document.title = "Rack"
      writeUrl({ piece: null })
    }
  }, [item])

  const row = pickRow(item)
  const off = discount(item)
  return (
    <>
      <div data-m="sheet-bar">
        <div data-m="steps">
          <button type="button" data-m="step" onClick={() => onStep(-1)} aria-label="Previous piece">
            {"<"}
          </button>
          <span>
            {pad(position.index + 1)}/{pad(position.total)}
          </span>
          <button type="button" data-m="step" onClick={() => onStep(1)} aria-label="Next piece">
            {">"}
          </button>
        </div>
        <span data-m="hint">Arrow keys: previous / next</span>
        <SheetClose>
          Close<span data-m="hint"> [Esc]</span>
        </SheetClose>
      </div>
      <div data-m="sheet-main">
        <div data-m="sheet-media">
          <Gallery
            key={item.path}
            label={`Photos of ${item.name}`}
            images={item.images.map((template, index) => ({
              src: imageAt(template, 1080),
              alt: `${item.brand} ${item.name}, photo ${index + 1}`,
            }))}
          />
        </div>
        <div data-m="sheet-info">
          <p data-m="headline" translate="no">
            {item.brand}
          </p>
          <SheetTitle data-m="name" translate="no">
            {item.name}
          </SheetTitle>
          <Rule />
          <div data-m="stack">
            <KeyValue
              pairs={[
                {
                  key: "price",
                  label: "Price",
                  value: (
                    <>
                      {money(item.price.now)}
                      {off ? (
                        <>
                          {" "}
                          <s>{money(item.price.regular)}</s> -{off}%
                        </>
                      ) : null}
                      {item.price.unchecked ? " (not checked)" : null}
                    </>
                  ),
                },
                {
                  key: "size",
                  label: "Your size",
                  value: row ? `${sizeWithConversion(row)} · ${stockLabel(row.stock)}` : `${sizeLabel(item.size)} · not listed`,
                },
              ]}
            />
            {item.warn || item.note ? (
              <p data-m="note" data-tone={item.warn ? "solid" : undefined}>
                {typo(item.warn ? `! ${item.warn}` : (item.note ?? ""))}
              </p>
            ) : null}
            <Action href={item.url}>Open on SSENSE</Action>
          </div>
          <Rule />
          <KeyValue
            pairs={[
              { key: "type", label: "Type", value: typeLabel(item.category) },
              { key: "origin", label: "Made in", value: item.origin ?? "--" },
              { key: "fabric", label: "Fabric", value: item.composition ?? "--" },
              { key: "color", label: "Color", value: item.color ?? "--" },
              { key: "season", label: "Season", value: item.season ? `${item.season} (${item.sku})` : item.sku },
              { key: "model", label: "Model", value: item.model ? typo(item.model) : "--" },
            ]}
          />
          <Rule />
          <Measurements item={item} data={data} />
          <Rule />
          {item.summary ? <p>{typo(item.summary)}</p> : null}
          {item.features.length ? (
            <ul data-m="list">
              {item.features.map((feature) => (
                <li key={feature}>{typo(feature)}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </>
  )
}

export { Detail }
