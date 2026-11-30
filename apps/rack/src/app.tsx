import { type MouseEvent, useMemo, useState, useSyncExternalStore } from "react"
import { navigate, search, subscribe } from "../../navigation"
import { readImport, blockList, brands, catalog, chartFile, editable, foryou, isStale, picks } from "./data"
import { checkedLabel, pad2 } from "./format"
import { readParam } from "./url"
import { Block } from "./views/block"
import { Brands } from "./views/brands"
import { ChartView } from "./views/chart"
import { ForYou } from "./views/foryou"
import { Picks } from "./views/picks"
import { Wardrobe } from "./views/wardrobe"

type Page = "foryou" | "picks" | "wardrobe" | "brands" | "chart" | "block"

const many = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`

const HOME = location.pathname
const hrefFor = (page: Page) => (page === "foryou" ? HOME : `${HOME}?view=${page}`)

window.addEventListener("popstate", () => {
  if (isStale()) location.reload()
})

function App() {
  const query = useSyncExternalStore(subscribe, search)
  const [imported, setImported] = useState(readImport)
  const [list, setList] = useState(blockList)
  const blocked = list ? list.designers.length + list.origins.length + list.colors.length : 0
  const [currentChart, setChart] = useState(chartFile)
  const [currentRank, setRank] = useState(foryou)
  const owned = useMemo(
    () =>
      (imported?.pieces ?? catalog?.pieces ?? []).filter(
        (piece) => piece.status !== "returned" && piece.status !== "sold",
      ),
    [imported],
  )
  const placements = currentChart?.themes.length ?? 0

  const pages: { value: Page; label: string; count: number | null }[] = [
    { value: "foryou", label: "For you", count: currentRank?.items.length ?? null },
    { value: "picks", label: "Picks", count: picks.items.length },
    { value: "wardrobe", label: "Wardrobe", count: imported || catalog ? owned.length : null },
    { value: "brands", label: "Brands", count: brands?.brands.length ?? null },
    // Chart shows a chart that exists; with the dev server's API it also sets one up.
    ...(editable || placements ? [{ value: "chart" as const, label: "Chart", count: placements }] : []),
    // Block needs the dev server's API, so a static copy has no Block view.
    ...(blockList ? [{ value: "block" as const, label: "Block", count: blocked }] : []),
  ]

  const meta: Record<Page, string> = {
    foryou: currentRank
      ? `${many(currentRank.items.length, "piece")} in your size · checked ${checkedLabel(currentRank.checkedAt)} · USD`
      : "not ranked yet",
    picks: picks.checkedAt
      ? `${many(picks.items.length, "piece")} · checked ${checkedLabel(picks.checkedAt)} · USD`
      : "No picks yet",
    wardrobe: imported
      ? `${many(owned.length, "piece")} · ${imported.name}`
      : catalog?.builtAt
        ? `${many(owned.length, "piece")} · built ${checkedLabel(catalog.builtAt)}`
        : "no catalog yet",
    brands: brands
      ? `${many(brands.brands.length, "designer")} · scored ${checkedLabel(brands.builtAt)}`
      : "not scored yet",
    chart: placements ? `${many(placements, "placement")} · signs only, no birth data` : "no chart yet",
    block: `${blocked} blocked · saved in profile.json`,
  }

  const params = new URLSearchParams(query)
  // Older Picks links have no view parameter.
  const legacy = !params.has("view") && ["piece", "type", "sort"].some((key) => params.has(key))
  const page = legacy
    ? "picks"
    : readParam(
        "view",
        pages.map((p) => p.value),
      )
  const selected = page === "picks" ? picks.items.find((item) => item.sku === params.get("piece")) : undefined
  const title = selected ? `${selected.brand} ${selected.name}` : pages.find((p) => p.value === page)?.label
  // Views are links: Cmd/Ctrl+click or a middle click opens one in a new tab, a plain click switches in place.
  // After a block list change the loaded data is old, so the link loads the view fresh.
  const go = (next: Page) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || isStale()) return
    event.preventDefault()
    navigate(hrefFor(next))
  }

  return (
    <>
      <title>{`${title} · Rack`}</title>
      <a href="#content">Skip to content</a>
      <header>
        <h1>Rack</h1>
        <nav aria-label="Views">
          {pages.map((p) => (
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
        <p>{meta[page]}</p>
      </header>
      {page === "foryou" ? (
        <ForYou file={currentRank} chartMode={Boolean(placements)} />
      ) : page === "picks" ? (
        <Picks selected={selected} />
      ) : page === "wardrobe" ? (
        <Wardrobe imported={imported} pieces={owned} onImport={setImported} />
      ) : page === "block" ? (
        <Block list={list} onChange={setList} />
      ) : page === "chart" ? (
        <ChartView
          file={currentChart}
          ranked={currentRank}
          owned={owned}
          onSave={(chart, rank) => {
            setChart(chart)
            setRank(rank)
          }}
        />
      ) : (
        <Brands />
      )}
    </>
  )
}

export { App }
