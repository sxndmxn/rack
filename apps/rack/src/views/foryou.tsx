import { rankWeights } from "@micro/recommender/score"
import type { ForYouFile, ForYouItem } from "../data"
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
  { value: "dress", label: "Dresses" },
  { value: "jumpsuit", label: "Jumpsuits" },
  { value: "bodysuit", label: "Bodysuits" },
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
  dress: "Dress",
  jumpsuit: "Jumpsuit",
  bodysuit: "Bodysuit",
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

function ForYou({ file, chartMode }: { file: ForYouFile | null; chartMode: boolean }) {
  const kind = readParam(
    "kind",
    KINDS.map((k) => k.value),
  )
  const fabric = readFabric()
  const color = readColor()
  const items = file?.items ?? []
  const mix = file?.weights ?? rankWeights(chartMode)
  const percent = (n: number) => `${Math.round(n * 100)} %`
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
    writeParams({ kind: next })
  }
  const chooseColor = (next: string) => {
    writeParams({ color: next })
  }
  const chooseFabric = (next: FabricChoice) => {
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
          Ranked by brand ({percent(mix.brand)}), wardrobe similarity ({percent(mix.wardrobe)}), and discount (
          {percent(mix.discount)}){mix.chart ? `, with chart fit (${percent(mix.chart)})` : ""}. Each card opens SSENSE
          in a new tab.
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
          <p>{file ? "Nothing in this view." : "Nothing ranked yet. Run: just rack refresh"}</p>
        )}
      </main>
    </>
  )
}

export { ForYou, Card }
