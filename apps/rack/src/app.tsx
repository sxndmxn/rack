import { createDialogController, DialogTrigger } from "@ui-sdk/react/dialog"
import { useMemo, useState, type KeyboardEvent } from "react"
import raw from "./data/items.json"
import { Detail } from "./detail"
import { Filter } from "./filter"
import { checkedLabel, discount, headline, imageAt, pickRow, refFor, sizeLabel, stockLabel, typeLabel } from "./format"
import { Price } from "./price"
import { Sheet } from "./sheet"
import type { Data, Item, Section } from "./types"
import { readUrl, writeUrl } from "./url"

const data = raw as Data

// Runs once when the module loads, before the first render: the piece a deep link opens.
const linked = data.items.find((item) => item.sku === new URLSearchParams(location.search).get("piece"))
if (linked) document.title = `${linked.brand} ${linked.name} · Rack`

type View = "all" | Section
type Order = "pick" | "price" | "discount"

const VIEWS: { value: View; label: string }[] = [
  { value: "all", label: "All" },
  { value: "bottoms", label: "Bottoms" },
  { value: "shoes", label: "Shoes" },
  { value: "outerwear", label: "Outerwear" },
  { value: "tops", label: "Tops" },
]

const ORDERS: { value: Order; label: string }[] = [
  { value: "pick", label: "Best match" },
  { value: "price", label: "Price" },
  { value: "discount", label: "Discount" },
]

const sorters: Record<Order, (a: Item, b: Item) => number> = {
  pick: () => 0,
  price: (a, b) => a.price.now - b.price.now,
  discount: (a, b) => discount(b) - discount(a),
}

// Card contract: a dialog trigger holding an image and one span per line (a button allows phrasing content only).
function Card({ item, priority }: { item: Item; priority: boolean }) {
  const row = pickRow(item)
  const fit = row ? headline(row.m, refFor(data, item)) : null
  const image = item.images[0]
  return (
    <>
      {image ? (
        <img
          src={imageAt(image, 480)}
          alt=""
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          draggable={false}
        />
      ) : null}
      <b translate="no">{item.brand}</b>
      <span translate="no">{item.name}</span>
      <span>
        <Price now={item.price.now} regular={item.price.regular} />
      </span>
      <span>
        {sizeLabel(item.size)} · {stockLabel(row?.stock ?? 0)}
      </span>
      <span>{[typeLabel(item.category), (item.origin ?? "--").toUpperCase(), item.season].filter(Boolean).join(" · ")}</span>
      {fit ? <span>{fit}</span> : null}
      {item.saved || item.warn ? (
        <span>
          {item.saved ? <mark>Saved</mark> : null}
          {item.warn ? <strong>! Fit</strong> : null}
        </span>
      ) : null}
    </>
  )
}

function App() {
  const [initial] = useState(() => readUrl(VIEWS.map((v) => v.value), ORDERS.map((o) => o.value)))
  const [view, setView] = useState<View>(initial.view)
  const [order, setOrder] = useState<Order>(initial.order)
  const [sheet] = useState(() => createDialogController<Item>())
  const shown = useMemo(
    () => data.items.filter((item) => view === "all" || item.section === view).sort(sorters[order]),
    [view, order],
  )
  const options = VIEWS.map((v) => ({
    ...v,
    count: v.value === "all" ? data.items.length : data.items.filter((item) => item.section === v.value).length,
  }))

  const chooseView = (next: View) => {
    setView(next)
    writeUrl({ view: next })
  }

  const chooseOrder = (next: Order) => {
    setOrder(next)
    writeUrl({ order: next })
  }

  const show = (item: Item | undefined) => {
    document.title = item ? `${item.brand} ${item.name} · Rack` : "Rack"
    writeUrl({ piece: item?.sku ?? null })
  }

  const step = (by: number) => {
    const current = sheet.getPayload() ?? linked
    if (!current) return
    const index = shown.findIndex((item) => item.path === current.path)
    const next = shown[(index + by + shown.length) % shown.length]
    if (next) void sheet.open({ payload: next })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('[data-slot="carousel-viewport"]')) return
    if (event.key === "ArrowLeft") step(-1)
    if (event.key === "ArrowRight") step(1)
  }

  return (
    <>
      <a href="#content">Skip to content</a>
      <header>
        <h1>Rack</h1>
        <p>
          {data.items.length} pieces · checked {checkedLabel(data.checkedAt)} · USD
        </p>
      </header>
      <search>
        <Filter label="Type" options={options} value={view} onValueChange={chooseView} />
        <Filter label="Sort" options={ORDERS} value={order} onValueChange={chooseOrder} />
        <p>
          +3 / -4 = cm larger / smaller than yours. Bottoms: your {data.refs.bottoms?.label ?? "--"}. Tops and jackets:
          your {data.refs.tops?.label ?? "--"}.
        </p>
      </search>
      <main id="content" tabIndex={-1}>
        {shown.length ? (
          <ul>
            {shown.map((item, index) => (
              <li key={item.path}>
                <DialogTrigger controller={sheet} payload={item}>
                  <Card item={item} priority={index < 10} />
                </DialogTrigger>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing in this view.</p>
        )}
      </main>
      <Sheet<Item> controller={sheet} onKeyDown={onKeyDown} onShow={show} defaultPayload={linked}>
        {(item) =>
          item ? (
            <Detail
              item={item}
              data={data}
              position={{ index: shown.findIndex((other) => other.path === item.path), total: shown.length }}
              onStep={step}
            />
          ) : null
        }
      </Sheet>
    </>
  )
}

export { App }
