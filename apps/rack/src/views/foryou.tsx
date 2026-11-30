import { useState } from "react"
import { foryou, type ForYouItem } from "../data"
import { badgeText } from "../badge"
import { colorLabel, colorOf, colorOptions, readColor } from "../color"
import { fabricLabel, fabricOf, fabricOptions, type FabricChoice, readFabric } from "../fabric"
import { Filter } from "../filter"
import { sizeLabel, typo } from "../format"
import { Price } from "../price"
import { readParam, writeParams } from "../url"

type Kind = "all" | ForYouItem["kind"]

const KINDS: { value: Kind; label: string }[] = [
  { value: "all", label: "All" },
  { value: "bottom", label: "Bottoms" },
  { value: "outer", label: "Outerwear" },
  { value: "knit", label: "Knits" },
  { value: "shirt", label: "Shirts" },
  { value: "tee", label: "Tees" },
  { value: "shoe", label: "Shoes" },
]

// "fits" = chosen by measurement; "no data" = SSENSE lists no measurements, so the size matches your usual label.
const VERDICT: Record<ForYouItem["verdict"], string> = {
  fits: "FITS YOU",
  "no data": "YOUR USUAL SIZE",
  check: "CHECK FIT",
}

const KIND_LABEL: Record<ForYouItem["kind"], string> = {
  bottom: "Bottom",
  outer: "Outerwear",
  knit: "Knit",
  shirt: "Shirt",
  tee: "Tee",
  shoe: "Shoes",
}

// Card contract, link card: the whole card opens the SSENSE page in a new tab.
function Card({ item, priority }: { item: ForYouItem; priority: boolean }) {
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`${item.brand} ${item.name}, size ${item.size} (opens SSENSE in a new tab)`}
    >
      <img
        src={item.image}
        alt=""
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        draggable={false}
      />
      <b translate="no">{item.brand}</b>
      <span translate="no">{item.name}</span>
      <span>
        <Price now={item.now} regular={item.regular} />
      </span>
      <span>
        {sizeLabel(item.size)} · {VERDICT[item.verdict]}
      </span>
      <span>
        {[
          KIND_LABEL[item.kind],
          colorLabel(colorOf(item.color, item.name)),
          fabricLabel(fabricOf(item.composition, item.name)),
          item.origin,
          item.season,
        ]
          .filter(Boolean)
          .join(" · ")
          .toUpperCase()}
      </span>
      {item.note ? <span>{typo(item.note)}</span> : null}
      {item.chart ? <span>{badgeText(item.chart.placement, item.chart.words)}</span> : null}
    </a>
  )
}

function ForYou() {
  const [kind, setKind] = useState<Kind>(() =>
    readParam(
      "kind",
      KINDS.map((k) => k.value),
    ),
  )
  const [fabric, setFabric] = useState<FabricChoice>(readFabric)
  const [color, setColor] = useState<string>(readColor)
  const items = foryou?.items ?? []
  const clothOf = (i: ForYouItem) => fabricOf(i.composition, i.name)
  const hueOf = (i: ForYouItem) => colorOf(i.color, i.name)
  const shown = items.filter(
    (i) =>
      (kind === "all" || i.kind === kind) &&
      (fabric === "all" || clothOf(i) === fabric) &&
      (color === "all" || hueOf(i) === color),
  )
  const options = KINDS.map((k) => ({
    ...k,
    count: k.value === "all" ? items.length : items.filter((i) => i.kind === k.value).length,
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
  return (
    <>
      <search>
        <Filter label="Kind" options={options} value={kind} onValueChange={chooseKind} />
        <Filter
          label="Fabric"
          options={fabricOptions(items.map(clothOf))}
          value={fabric}
          onValueChange={chooseFabric}
        />
        <Filter label="Color" options={colorOptions(items.map(hueOf))} value={color} onValueChange={chooseColor} />
        <p>
          Ranked by brand score (50 %), closeness to your wardrobe (30 %) and discount (20 %). Each card opens SSENSE in
          a new tab.
        </p>
      </search>
      <main id="content" tabIndex={-1}>
        {shown.length ? (
          <ul>
            {shown.map((item, i) => (
              <li key={item.url}>
                <Card item={item} priority={i < 10} />
              </li>
            ))}
          </ul>
        ) : (
          <p>{foryou ? "Nothing in this view." : "Nothing ranked yet. Run: just rack refresh"}</p>
        )}
      </main>
    </>
  )
}

export { ForYou, Card }
