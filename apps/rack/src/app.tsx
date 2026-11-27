import { Block, createSheetController, Filter, Flag, Sheet, SheetTrigger, Shell } from "@micro/ui"
import { useMemo, useState, type KeyboardEvent } from "react"
import raw from "./data/items.json"
import { Detail } from "./detail"
import { checkedLabel, discount, headline, imageAt, money, pickRow, refFor, sizeLabel, stockLabel, typeLabel } from "./format"
import type { Data, Item, Section } from "./types"

const data = raw as Data

type View = "all" | Section

const VIEWS: { value: View; label: string }[] = [
  { value: "all", label: "All" },
  { value: "bottoms", label: "Bottoms" },
  { value: "shoes", label: "Shoes" },
  { value: "outerwear", label: "Outerwear" },
  { value: "tops", label: "Tops" },
]

function Card({ item }: { item: Item }) {
  const row = pickRow(item)
  const off = discount(item)
  const fit = row ? headline(row.m, refFor(data, item)) : null
  return (
    <Block
      image={item.images[0] ? imageAt(item.images[0], 480) : undefined}
      alt={`${item.brand} ${item.name}`}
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
        `${typeLabel(item.category)} · ${(item.origin ?? "--").toUpperCase()}`,
        ...(fit ? [fit] : []),
      ]}
      flags={
        <>
          {item.season ? <Flag>{item.season}</Flag> : null}
          {item.saved ? <Flag>Saved</Flag> : null}
          {item.warn ? <Flag tone="solid">! Fit</Flag> : null}
        </>
      }
    />
  )
}

function App() {
  const [view, setView] = useState<View>("all")
  const [sheet] = useState(() => createSheetController<Item>())
  const shown = useMemo(() => data.items.filter((item) => view === "all" || item.section === view), [view])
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
      toolbar={<Filter label="Type" options={options} value={view} onValueChange={setView} />}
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
