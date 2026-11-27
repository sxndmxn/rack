import { DialogClose, DialogTitle } from "@ui-sdk/react/dialog"
import type { ReactNode } from "react"
import {
  cm,
  delta,
  imageAt,
  METRIC_LABEL,
  metricsOf,
  pickRow,
  refFor,
  sizeLabel,
  sizeWithConversion,
  stockLabel,
  typeLabel,
  typo,
} from "./format"
import { Gallery } from "./gallery"
import { Price } from "./price"
import type { Data, Item, SizeRow } from "./types"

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

function Pairs({ pairs }: { pairs: [string, ReactNode][] }) {
  return (
    <dl>
      {pairs.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// Table contract: <mark> marks your size, <s> marks a sold-out size, and <tfoot> holds the comparison rows.
function Measurements({ item, data }: { item: Item; data: Data }) {
  const metrics = metricsOf(item.sizes)
  const ref = metrics.length ? refFor(data, item) : undefined
  const pick = pickRow(item)
  const label = (row: SizeRow) => {
    const text = sizeLabel(row.size)
    if (row.size === item.size) return <mark>{text}</mark>
    return row.stock === 0 ? <s>{text}</s> : text
  }
  const compared = (key: string, value: ReactNode) => (ref?.compare.includes(key) ? value : null)
  return (
    <>
      <div role="region" aria-label="Sizes" tabIndex={0}>
        <table>
          <caption>{metrics.length ? "Measurements, cm, laid flat" : "Stock"}</caption>
          <thead>
            <tr>
              <th scope="col">Size</th>
              {metrics.map((key) => (
                <th scope="col" key={key}>
                  {METRIC_LABEL[key] ?? key}
                </th>
              ))}
              <th scope="col">Stock</th>
            </tr>
          </thead>
          <tbody>
            {bySize(item.sizes).map((row) => (
              <tr key={row.size}>
                <th scope="row">{label(row)}</th>
                {metrics.map((key) => (
                  <td key={key}>{cm(row.m[key])}</td>
                ))}
                <td>{row.stock === 0 ? "--" : row.stock}</td>
              </tr>
            ))}
          </tbody>
          {ref ? (
            <tfoot>
              <tr>
                <th scope="row">Yours</th>
                {metrics.map((key) => (
                  <td key={key}>{compared(key, cm(ref.m[key]))}</td>
                ))}
                <td />
              </tr>
              {pick ? (
                <tr>
                  <th scope="row">{sizeLabel(item.size)} vs yours</th>
                  {metrics.map((key) => (
                    <td key={key}>{compared(key, delta(pick.m[key], ref.m[key]))}</td>
                  ))}
                  <td />
                </tr>
              ) : null}
            </tfoot>
          ) : null}
        </table>
      </div>
      {metrics.length ? null : (
        <p>
          <small>SSENSE lists no measurements for this piece.</small>
        </p>
      )}
      {ref ? (
        <p>
          <small>
            Yours = your {ref.label}. {ref.source}
          </small>
        </p>
      ) : null}
    </>
  )
}

function Detail({ item, data, position, onStep }: DetailProps) {
  const row = pickRow(item)
  return (
    <>
      <header>
        <nav aria-label="Pieces">
          <button type="button" onClick={() => onStep(-1)} aria-label="Previous piece">
            {"<"}
          </button>
          <output>
            {pad(position.index + 1)}/{pad(position.total)}
          </output>
          <button type="button" onClick={() => onStep(1)} aria-label="Next piece">
            {">"}
          </button>
        </nav>
        <p>
          <kbd>←</kbd> <kbd>→</kbd> previous / next
        </p>
        <DialogClose>
          Close <kbd>Esc</kbd>
        </DialogClose>
      </header>
      <article>
        <figure>
          <Gallery
            key={item.path}
            label={`Photos of ${item.name}`}
            images={item.images.map((template, index) => ({
              src: imageAt(template, 1080),
              alt: `${item.brand} ${item.name}, photo ${index + 1}`,
            }))}
          />
        </figure>
        <section>
          <hgroup>
            <p translate="no">{item.brand}</p>
            <DialogTitle translate="no">{item.name}</DialogTitle>
          </hgroup>
          <hr />
          <Pairs
            pairs={[
              [
                "Price",
                <>
                  <Price now={item.price.now} regular={item.price.regular} />
                  {item.price.unchecked ? " (not checked)" : null}
                </>,
              ],
              [
                "Your size",
                row ? `${sizeWithConversion(row)} · ${stockLabel(row.stock)}` : `${sizeLabel(item.size)} · not listed`,
              ],
            ]}
          />
          {item.warn ? (
            <aside role="note">
              <strong>! {typo(item.warn)}</strong>
            </aside>
          ) : item.note ? (
            <aside role="note">{typo(item.note)}</aside>
          ) : null}
          <p>
            <a href={item.url} target="_blank" rel="noreferrer" aria-label="Open on SSENSE (opens in a new tab)">
              Open on SSENSE <span aria-hidden="true">↗</span>
            </a>
          </p>
          <hr />
          <Pairs
            pairs={[
              ["Type", typeLabel(item.category)],
              ["Made in", item.origin ?? "--"],
              ["Fabric", item.composition ?? "--"],
              ["Color", item.color ?? "--"],
              ["Season", item.season ? `${item.season} (${item.sku})` : item.sku],
              ["Model", item.model ? typo(item.model) : "--"],
            ]}
          />
          <hr />
          <Measurements item={item} data={data} />
          <hr />
          {item.summary ? <p>{typo(item.summary)}</p> : null}
          {item.features.length ? (
            <ul>
              {item.features.map((feature) => (
                <li key={feature}>{typo(feature)}</li>
              ))}
            </ul>
          ) : null}
        </section>
      </article>
    </>
  )
}

export { Detail }
