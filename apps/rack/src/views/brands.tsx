import { useState } from "react"
import { blockList, brands, changeBlock } from "../data"
import { Filter } from "../filter"
import { readParam, writeParams } from "../url"

// "New to you" is the default: finding brands you do not own yet is the usual task here.
type Show = "new" | "owned" | "everything"

const pct = (n: number) => `${Math.round(n * 100)}`

// Ranks stay the global rank, so a brand keeps its number in every filter.
const ranked = (brands?.brands ?? []).map((b, i) => ({ ...b, rank: i + 1 }))

// Files written before designer profiles, or with no story weight, have no story score to show.
const storyless = ranked.every((b) => !b.story)

const SHOWS: { value: Show; label: string; count: number }[] = [
  { value: "new", label: "New to you", count: ranked.filter((b) => !b.owned).length },
  { value: "owned", label: "Owned", count: ranked.filter((b) => b.owned).length },
  { value: "everything", label: "All", count: ranked.length },
]

function Brands() {
  const [show, setShow] = useState<Show>(() =>
    readParam(
      "show",
      SHOWS.map((s) => s.value),
    ),
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const attributeOnly = brands?.attributeOnly ?? true
  const rows = ranked.filter((b) => show === "everything" || (show === "owned") === b.owned)
  const chooseShow = (next: Show) => {
    setShow(next)
    writeParams({ show: next === "new" ? null : next })
  }
  // The row leaves Brands and For you. Unblock it in the Block view; it comes back at once.
  const block = async (slug: string) => {
    setBusy(true)
    const reply = await changeBlock("add", "designer", slug)
    if (reply.error) {
      setError(reply.error)
      setBusy(false)
      return
    }
    location.reload()
  }
  return (
    <>
      <search>
        <Filter label="Show" options={SHOWS} value={show} onValueChange={chooseShow} />
        <p>
          {!brands
            ? "No scores yet. Run: just rack brands"
            : brands.attributeOnly
              ? "Score = how close each brand's pieces are to your wardrobe (kinds, colors, fabrics, cut, price). SSENSE recommendations are not blended in yet."
              : storyless
                ? "Score = 70 % Look (close to your wardrobe) + 30 % SSENSE (recommended next to your pieces)."
                : "Score = Look (close to your wardrobe) + SSENSE (recommended next to your pieces) + Story (what SSENSE writes about the designer, close to designers you like)."}
        </p>
        {error ? <p role="alert">{error}</p> : null}
      </search>
      <main id="content" tabIndex={-1}>
        {rows.length ? (
          <div role="region" aria-label="Brands" tabIndex={0}>
            <table>
              <caption>Brands like your wardrobe</caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Brand</th>
                  <th scope="col">Score</th>
                  <th scope="col">Look</th>
                  <th scope="col">SSENSE</th>
                  <th scope="col">Story</th>
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.slug}>
                    <th scope="row">{b.rank}</th>
                    <td>
                      <a
                        href={`https://www.ssense.com/en-us/${brands?.gender ?? "men"}/designers/${b.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        translate="no"
                      >
                        {b.name}
                      </a>
                      {b.isNew ? <mark>New</mark> : null}
                      {b.owned ? <small> owned</small> : null}
                      {blockList ? (
                        <button
                          type="button"
                          aria-label={`Block ${b.name}`}
                          disabled={busy}
                          onClick={() => void block(b.slug)}
                        >
                          Block
                        </button>
                      ) : null}
                    </td>
                    <td>{pct(b.score)}</td>
                    <td>{pct(b.attribute)}</td>
                    <td>{attributeOnly ? "--" : pct(b.corec)}</td>
                    <td>{storyless ? "--" : pct(b.story ?? 0)}</td>
                    <td>{b.reasons.join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>{brands ? "Nothing in this view." : "Nothing scored yet."}</p>
        )}
      </main>
    </>
  )
}

export { Brands }
