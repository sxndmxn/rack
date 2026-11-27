import { Block, createSheetController, Filter, Flag, Sheet, SheetTrigger, Shell } from "@micro/ui"
import { useMemo, useState, type KeyboardEvent } from "react"
import raw from "./data/items.json"
import { Detail } from "./detail"
import { checkedLabel, discount, headline, imageAt, money, pickRow, refFor, sizeLabel, stockLabel, typeLabel } from "./format"
import type { Data, Item, Section } from "./types"

const data = raw as Data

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

function Card({ item }: { item: Item }) {
  const row = pickRow(item)
  const off = discount(item)
  const fit = row ? headline(row.m, refFor(data, item)) : null
  return (
    <Block
      image={item.images[0] ? imageAt(item.images[0], 480) : undefined}
      title={item.brand}
      lines={[
        item.name,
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
  const [view, setView] = useState<View>("all")
  const [order, setOrder] = useState<Order>("pick")
  const [sheet] = useState(() => createSheetController<Item>())
  const shown = useMemo(
    () => data.items.filter((item) => view === "all" || item.section === view).sort(sorters[order]),
    [view, order],
  )
  const options = VIEWS.map((v) => ({
    ...v,
    count: v.value === "all" ? data.items.length : data.items.filter((item) => item.section === v.value).length,
  }))

  const step = (by: number) => {
    const current = sheet.getPayload()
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
          <Filter label="Type" options={options} value={view} onValueChange={setView} />
          <Filter label="Sort" options={ORDERS} value={order} onValueChange={setOrder} />
          <p data-m="legend">
            +3 / -4 = cm larger / smaller than yours. Bottoms: your {data.refs.bottoms?.label ?? "--"}. Tops and
            jackets: your {data.refs.tops?.label ?? "--"}.
          </p>
        </>
      }
    >
      {shown.length ? (
        <ul data-m="grid">
          {shown.map((item) => (
            <li key={item.path}>
              <SheetTrigger controller={sheet} payload={item}>
                <Card item={item} />
              </SheetTrigger>
            </li>
          ))}
        </ul>
      ) : (
        <p data-m="empty">Nothing in this view.</p>
      )}
      <Sheet<Item> controller={sheet} onKeyDown={onKeyDown}>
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
