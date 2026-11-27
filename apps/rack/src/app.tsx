import { Block, createSheetController, Filter, Flag, Sheet, SheetTrigger, Shell } from "@micro/ui"
import { useMemo, useState, type KeyboardEvent } from "react"
import raw from "./data/items.json"
import { Detail } from "./detail"
import { checkedLabel, discount, headline, imageAt, money, pickRow, refFor, sizeLabel, stockLabel, typeLabel } from "./format"
import { readUrl, writeUrl } from "./url"
import type { Data, Item, Section } from "./types"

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

function Card({ item, priority }: { item: Item; priority: boolean }) {
  const row = pickRow(item)
  const off = discount(item)
  const fit = row ? headline(row.m, refFor(data, item)) : null
  return (
    <Block
      image={item.images[0] ? imageAt(item.images[0], 480) : undefined}
      priority={priority}
      title={item.brand}
      lines={[
        <span translate="no">{item.name}</span>,
        <>
          {money(item.price.now)}
          {off ? (
            <>
              {" "}
              <s>{money(item.price.regular)}</s> -{off}%
            </>
          ) : null}
        </>,
        `${sizeLabel(item.size)} · ${stockLabel(row?.stock ?? 0)}`,
        [typeLabel(item.category), (item.origin ?? "--").toUpperCase(), item.season].filter(Boolean).join(" · "),
        ...(fit ? [fit] : []),
      ]}
      flags={
        <>
          {item.saved ? <Flag>Saved</Flag> : null}
          {item.warn ? <Flag tone="solid">! Fit</Flag> : null}
        </>
      }
    />
  )
}

function App() {
  const [initial] = useState(() => readUrl(VIEWS.map((v) => v.value), ORDERS.map((o) => o.value)))
  const [view, setView] = useState<View>(initial.view)
  const [order, setOrder] = useState<Order>(initial.order)
  const [sheet] = useState(() => createSheetController<Item>())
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
    <Shell
      title="Rack"
      meta={
        <>
          {data.items.length} pieces · checked {checkedLabel(data.checkedAt)} · USD
        </>
      }
      toolbar={
        <>
          <Filter label="Type" options={options} value={view} onValueChange={chooseView} />
          <Filter label="Sort" options={ORDERS} value={order} onValueChange={chooseOrder} />
          <p data-m="legend">
            +3 / -4 = cm larger / smaller than yours. Bottoms: your {data.refs.bottoms?.label ?? "--"}. Tops and
            jackets: your {data.refs.tops?.label ?? "--"}.
          </p>
        </>
      }
    >
      {shown.length ? (
        <ul data-m="grid">
          {shown.map((item, index) => (
            <li key={item.path}>
              <SheetTrigger controller={sheet} payload={item}>
                <Card item={item} priority={index < 10} />
              </SheetTrigger>
            </li>
          ))}
        </ul>
      ) : (
        <p data-m="empty">Nothing in this view.</p>
      )}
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
    </Shell>
  )
}

export { App }
