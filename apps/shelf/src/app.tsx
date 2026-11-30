import { Field, FieldLabel } from "@ui-sdk/react/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { type MouseEvent, useSyncExternalStore } from "react"
import { navigate, search, subscribe } from "../../navigation"
import { online, pad2, shelf } from "./books"
import type { Book } from "./types"
import { Covers } from "./views/covers"
import { Table } from "./views/table"

type View = "covers" | "table"

// "online" = free to read or to borrow on Open Library. "search" = the lookup confirmed no Open Library record:
// the book may still be easy to buy, and its store links still work.
type Show = "all" | "isbn" | "online" | "search"

const TEST: Record<Show, (book: Book) => boolean> = {
  all: () => true,
  isbn: (book) => Boolean(book.openLibrary?.isbn),
  online,
  search: (book) => !book.openLibrary,
}

const LABELS: { value: Show; label: string }[] = [
  { value: "all", label: "All" },
  { value: "isbn", label: "ISBN found" },
  { value: "online", label: "Online" },
  { value: "search", label: "No record" },
]

const SHOWS = LABELS.map((show) => ({ ...show, count: shelf.books.filter(TEST[show.value]).length }))

const VIEWS: { value: View; label: string }[] = [
  { value: "covers", label: "Covers" },
  { value: "table", label: "Table" },
]

const checked =
  shelf.builtAt &&
  new Date(shelf.builtAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })

// View and filter live in the URL, so a link or a reload brings back the same page.
const HOME = location.pathname
const param = (key: string) => new URLSearchParams(location.search).get(key)
const firstView = (): View => VIEWS.find((v) => v.value === param("view"))?.value ?? "covers"
const firstShow = (): Show => SHOWS.find((s) => s.value === param("show"))?.value ?? "all"

const hrefFor = (view: View, show: Show) => {
  const params = new URLSearchParams()
  if (view !== "covers") params.set("view", view)
  if (show !== "all") params.set("show", show)
  const query = params.toString()
  return query ? `${HOME}?${query}` : HOME
}

function App() {
  useSyncExternalStore(subscribe, search)
  const view = firstView()
  const show = firstShow()
  const books = shelf.books.filter(TEST[show])

  // Views are links: Cmd/Ctrl+click or a middle click opens one in a new tab, a plain click switches in place.
  const go = (next: View) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(hrefFor(next, show))
  }

  const choose = (next: Show) => {
    navigate(hrefFor(view, next))
  }

  return (
    <>
      <title>{`${view === "covers" ? "Covers" : "Table"} · Shelf`}</title>
      <a href="#content">Skip to content</a>
      <header>
        <h1>Shelf</h1>
        <nav aria-label="Views">
          {VIEWS.map((v) => (
            <a
              key={v.value}
              href={hrefFor(v.value, show)}
              aria-current={v.value === view ? "page" : undefined}
              onClick={go(v.value)}
            >
              {v.label}
            </a>
          ))}
        </nav>
        <p>
          {shelf.books.length} books · {shelf.posts.length} lists{checked ? ` · checked ${checked}` : ""}
        </p>
      </header>
      <search>
        <Field>
          <FieldLabel>Show</FieldLabel>
          <SegmentedControl<Show>
            value={show}
            onValueChange={(next) => {
              if (next !== null) choose(next)
            }}
          >
            <SegmentedControlIndicator />
            {SHOWS.map((option) => (
              <SegmentedControlItem key={option.value} value={option.value}>
                {option.label} <small>{pad2(option.count)}</small>
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
        <p>
          Store links search Amazon, Bookshop (new) and AbeBooks (used and rare). Shelf does not check stock or prices.
          Online: free to read or borrow on Open Library. No record: the lookup found no Open Library record with the
          same title and author.
        </p>
      </search>
      <main id="content" tabIndex={-1}>
        {!books.length ? (
          <p>
            {shelf.books.length
              ? "Nothing in this view."
              : "Add a reading note with just shelf-lookup followed by the note path."}
          </p>
        ) : view === "covers" ? (
          <Covers books={books} />
        ) : (
          <Table books={books} />
        )}
      </main>
    </>
  )
}

export { App }
