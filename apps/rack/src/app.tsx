import { useState } from "react"
import { brands, catalog, picks } from "./data"
import { Filter } from "./filter"
import { checkedLabel } from "./format"
import { readParam, writeParams } from "./url"
import { Brands } from "./views/brands"
import { Picks } from "./views/picks"
import { Wardrobe } from "./views/wardrobe"

type Page = "picks" | "wardrobe" | "brands"

const owned = (catalog?.pieces ?? []).filter((p) => p.status !== "returned" && p.status !== "sold")

const PAGES: { value: Page; label: string; count?: number }[] = [
  { value: "picks", label: "Picks", count: picks.items.length },
  { value: "wardrobe", label: "Wardrobe", ...(catalog ? { count: owned.length } : {}) },
  { value: "brands", label: "Brands", ...(brands ? { count: brands.brands.length } : {}) },
]

const META: Record<Page, string> = {
  picks: `${picks.items.length} pieces · checked ${checkedLabel(picks.checkedAt)} · USD`,
  wardrobe: catalog?.builtAt ? `${owned.length} pieces · built ${checkedLabel(catalog.builtAt)}` : "no catalog yet",
  brands: brands ? `${brands.brands.length} designers · scored ${checkedLabel(brands.builtAt)}` : "not scored yet",
}

function App() {
  const [page, setPage] = useState<Page>(() => readParam("view", PAGES.map((p) => p.value)))
  const choosePage = (next: Page) => {
    setPage(next)
    writeParams({ view: next, type: null, sort: null, kind: null, piece: null })
  }
  const switcher = <Filter label="View" options={PAGES} value={page} onValueChange={choosePage} />
  return (
    <>
      <a href="#content">Skip to content</a>
      <header>
        <h1>Rack</h1>
        <p>{META[page]}</p>
      </header>
      {page === "picks" ? <Picks switcher={switcher} /> : page === "wardrobe" ? <Wardrobe switcher={switcher} /> : <Brands switcher={switcher} />}
    </>
  )
}

export { App }
