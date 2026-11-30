import { type MouseEvent, useState } from "react"
import { blockList, brands, catalog, chartFile, editable, foryou, isStale, picks } from "./data"
import { checkedLabel, pad2 } from "./format"
import { readParam, writeParams } from "./url"
import { Block } from "./views/block"
import { Brands } from "./views/brands"
import { ChartView } from "./views/chart"
import { ForYou } from "./views/foryou"
import { Picks } from "./views/picks"
import { Wardrobe } from "./views/wardrobe"

type Page = "foryou" | "picks" | "wardrobe" | "brands" | "chart" | "block"

const owned = (catalog?.pieces ?? []).filter((p) => p.status !== "returned" && p.status !== "sold")

const blocked = blockList ? blockList.designers.length + blockList.origins.length + blockList.colors.length : 0

const placements = chartFile?.themes.length ?? 0

const PAGES: { value: Page; label: string; count: number | null }[] = [
  { value: "foryou", label: "For you", count: foryou?.items.length ?? null },
  { value: "picks", label: "Picks", count: picks.items.length },
  { value: "wardrobe", label: "Wardrobe", count: catalog ? owned.length : null },
  { value: "brands", label: "Brands", count: brands?.brands.length ?? null },
  // Chart shows a chart that exists; with the dev server's API it also sets one up.
  ...(editable || placements ? [{ value: "chart" as const, label: "Chart", count: placements }] : []),
  // Block needs the dev server's API, so a static copy has no Block view.
  ...(blockList ? [{ value: "block" as const, label: "Block", count: blocked }] : []),
]

const many = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`

const META: Record<Page, string> = {
  foryou: foryou
    ? `${many(foryou.items.length, "piece")} in your size · checked ${checkedLabel(foryou.checkedAt)} · USD`
    : "not ranked yet",
  picks: `${many(picks.items.length, "piece")} · checked ${checkedLabel(picks.checkedAt)} · USD`,
  wardrobe: catalog?.builtAt
    ? `${many(owned.length, "piece")} · built ${checkedLabel(catalog.builtAt)}`
    : "no catalog yet",
  brands: brands
    ? `${many(brands.brands.length, "designer")} · scored ${checkedLabel(brands.builtAt)}`
    : "not scored yet",
  chart: placements ? `${many(placements, "placement")} · signs only, no birth data` : "no chart yet",
  block: `${blocked} blocked · saved in profile.json`,
}

const HOME = location.pathname
const hrefFor = (page: Page) => (page === "foryou" ? HOME : `${HOME}?view=${page}`)

// Links made before For you existed (?piece=, ?type= or ?sort= with no view) still open Picks.
const firstPage = (): Page => {
  const params = new URLSearchParams(location.search)
  const oldPicksLink = !params.has("view") && ["piece", "type", "sort"].some((key) => params.has(key))
  return oldPicksLink
    ? "picks"
    : readParam(
        "view",
        PAGES.map((p) => p.value),
      )
}

function App() {
  const [page, setPage] = useState<Page>(firstPage)

  // Views are links: Cmd/Ctrl+click or a middle click opens one in a new tab, a plain click switches in place.
  // After a block list change the loaded data is old, so the link loads the view fresh.
  const go = (next: Page) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || isStale()) return
    event.preventDefault()
    setPage(next)
    writeParams({
      view: next === "foryou" ? null : next,
      type: null,
      sort: null,
      kind: null,
      fabric: null,
      color: null,
      theme: null,
      from: null,
      piece: null,
      show: null,
    })
  }

  return (
    <>
      <a href="#content">Skip to content</a>
      <header>
        <h1>Rack</h1>
        <nav aria-label="Views">
          {PAGES.map((p) => (
            <a
              key={p.value}
              href={hrefFor(p.value)}
              aria-current={p.value === page ? "page" : undefined}
              onClick={go(p.value)}
            >
              {p.label}
              {p.count === null ? null : <small>{pad2(p.count)}</small>}
            </a>
          ))}
        </nav>
        <p>{META[page]}</p>
      </header>
      {page === "foryou" ? (
        <ForYou />
      ) : page === "picks" ? (
        <Picks />
      ) : page === "wardrobe" ? (
        <Wardrobe />
      ) : page === "block" ? (
        <Block />
      ) : page === "chart" ? (
        <ChartView />
      ) : (
        <Brands />
      )}
    </>
  )
}

export { App }
