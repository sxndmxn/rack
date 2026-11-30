import { createDialogController, DialogTrigger } from "@ui-sdk/react/dialog"
import { type KeyboardEvent, useMemo, useState } from "react"
import { picks as data } from "../data"
import { Detail } from "../detail"
import { badgeFor } from "../badge"
import { colorLabel, colorOf, colorOptions, readColor } from "../color"
import { fabricLabel, fabricOf, fabricOptions, type FabricChoice, readFabric } from "../fabric"
import { Filter } from "../filter"
import { discount, headline, imageAt, pickRow, refFor, sizeLabel, stockLabel, typeLabel } from "../format"
import { Price } from "../price"
import { Sheet } from "../sheet"
import type { Item, Section } from "../types"
import { readParam, writeParams } from "../url"

// Runs once when the module loads, before the first render: the piece a deep link opens.
const linked = data.items.find((item) => item.sku === new URLSearchParams(location.search).get("piece"))
if (linked) document.title = `${linked.brand} ${linked.name} · Rack`

type Type = "all" | Section
type Order = "pick" | "price" | "discount"

const TYPES: { value: Type; label: string }[] = [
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

const clothOf = (item: Item) => fabricOf(item.composition, item.name)
const hueOf = (item: Item) => colorOf(item.color, item.name)

const sorters: Record<Order, (a: Item, b: Item) => number> = {
  pick: () => 0,
  price: (a, b) => a.price.now - b.price.now,
  discount: (a, b) => discount(b) - discount(a),
}

// Card contract: a dialog trigger holding an image and one span per line (a button allows phrasing content only).
function Card({ item, priority }: { item: Item; priority: boolean }) {
  const row = pickRow(item)
  const ref = refFor(data, item)
  // A verdict only against a reference of the same section (bottoms vs your jeans, tops vs your tee) and no warning.
  const fit = row ? headline(row.m, ref, ref?.sections[0] === item.section && !item.warn) : null
  const badge = badgeFor({ name: item.name, color: item.color, composition: item.composition })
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
      <span>
        {[
          typeLabel(item.category),
          colorLabel(hueOf(item))?.toUpperCase(),
          fabricLabel(fabricOf(item.composition, item.name))?.toUpperCase(),
          (item.origin ?? "--").toUpperCase(),
          item.season,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {fit ? <span>{fit}</span> : null}
      {badge ? <span>{badge}</span> : null}
      {item.saved || item.warn ? (
        <span>
          {item.saved ? <mark>Saved</mark> : null}
          {item.warn ? <strong>! Fit</strong> : null}
        </span>
      ) : null}
    </>
  )
}

function Picks() {
  const [type, setType] = useState<Type>(() =>
    readParam(
      "type",
      TYPES.map((t) => t.value),
    ),
  )
  const [order, setOrder] = useState<Order>(() =>
    readParam(
      "sort",
      ORDERS.map((o) => o.value),
    ),
  )
  const [fabric, setFabric] = useState<FabricChoice>(readFabric)
  const [color, setColor] = useState<string>(readColor)
  const [sheet] = useState(() => createDialogController<Item>())
  const shown = useMemo(
    () =>
      data.items
        .filter((item) => type === "all" || item.section === type)
        .filter((item) => fabric === "all" || clothOf(item) === fabric)
        .filter((item) => color === "all" || hueOf(item) === color)
        .toSorted(sorters[order]),
    [type, fabric, color, order],
  )
  const options = TYPES.map((t) => ({
    ...t,
    count: t.value === "all" ? data.items.length : data.items.filter((item) => item.section === t.value).length,
  }))

  const chooseType = (next: Type) => {
    setType(next)
    writeParams({ type: next })
  }

  const chooseColor = (next: string) => {
    setColor(next)
    writeParams({ color: next })
  }

  const chooseFabric = (next: FabricChoice) => {
    setFabric(next)
    writeParams({ fabric: next })
  }

  const chooseOrder = (next: Order) => {
    setOrder(next)
    writeParams({ sort: next })
  }

  const show = (item: Item | undefined) => {
    document.title = item ? `${item.brand} ${item.name} · Rack` : "Rack"
    writeParams({ piece: item?.sku ?? null })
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
      <search>
        <Filter label="Type" options={options} value={type} onValueChange={chooseType} />
        <Filter
          label="Fabric"
          options={fabricOptions(data.items.map(clothOf))}
          value={fabric}
          onValueChange={chooseFabric}
        />
        <Filter label="Color" options={colorOptions(data.items.map(hueOf))} value={color} onValueChange={chooseColor} />
        <Filter label="Sort" options={ORDERS} value={order} onValueChange={chooseOrder} />
        <p>
          Fits yours = within 2 cm of your {data.refs.bottoms?.label ?? "--"} or {data.refs.tops?.label ?? "--"}. +3 =
          cm larger. Jackets should be larger.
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

export { Picks }
