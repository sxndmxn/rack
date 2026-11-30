import { webUrl, type CatalogPiece } from "@micro/recommender/catalog"
import { bestTheme, PLACEMENTS, type Placement, SIGNS, type Theme } from "@micro/recommender/chart"
import { useState } from "react"
import { badgeText } from "../badge"
import { changeChart, type ChartFile, editable, type ForYouFile, markStale, readForYou } from "../data"
import { Filter } from "../filter"
import { readParam, writeParams } from "../url"
import { Card } from "./foryou"

// Birth-chart mode: the style theme each placement gives, and the pieces that fit it. With the dev server's API,
// "Edit chart" sets the placements. Rack stores sign names only, never a birth date, time or place.
type From = "foryou" | "wardrobe"

const ORDER = Object.keys(PLACEMENTS) as Placement[]
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const WORDS: Record<string, string> = { bast: "linen", cellulose: "silk, viscose" }

// One line per theme: "Venus in Scorpio (35 %): black, red · leather, denim · coated, slim · dark, punk. Intense, dark."
const themeLine = (t: Theme) =>
  `${cap(t.placement)} in ${cap(t.sign)} (${Math.round(t.weight * 100)} %): ${[
    t.colors.join(", "),
    t.fabrics.map((f) => WORDS[f] ?? f).join(", "),
    t.cuts.join(", "),
    t.themes.join(", "),
  ].join(" · ")}. ${cap(t.mood)}.`

function ChartView({
  file: saved,
  ranked,
  owned,
  onSave,
}: {
  file: ChartFile | null
  ranked: ForYouFile | null
  owned: CatalogPiece[]
  onSave: (chart: ChartFile, rank: ForYouFile | null) => void
}) {
  const file = saved ?? { chart: {}, themes: [] }
  const [editing, setEditing] = useState(() => editable && !file.themes.length)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const placed = ORDER.filter((p) => file.chart[p])
  const theme = readParam("theme", ["all", ...placed] as const)
  const from = readParam("from", ["foryou", "wardrobe"] as const)

  const setSign = async (placement: Placement, sign: string) => {
    setBusy(true)
    const reply = await changeChart(placement, sign)
    if (reply.error || !reply.list) {
      setBusy(false)
      setError(reply.error ?? "Rack's server sent no chart.")
      return
    }
    setError(null)
    onSave(reply.list, await readForYou())
    setBusy(false)
    if (theme !== "all" && !reply.list.chart[theme]) writeParams({ theme: null }, true)
    // For you was ranked again on disk: other views load fresh from now on.
    markStale()
  }
  const done = () => setEditing(false)

  const themes = file.themes.filter((t) => theme === "all" || t.placement === theme)
  const forYou = (ranked?.items ?? []).filter((i) => i.chart && (theme === "all" || i.chart.placement === theme))
  const wardrobe = owned.flatMap((p) => {
    const best = bestTheme(file.themes, { name: p.name, color: p.color ?? null, composition: p.fabric ?? null })
    return best && (theme === "all" || best.placement === theme) ? [{ piece: p, best }] : []
  })
  const themeOptions = [
    { value: "all" as const, label: "All" },
    ...placed.map((p) => ({ value: p, label: `${cap(p)} · ${cap(file.chart[p] ?? "")}` })),
  ]
  const fromOptions: { value: From; label: string; count: number }[] = [
    { value: "foryou", label: "For you", count: forYou.length },
    { value: "wardrobe", label: "Wardrobe", count: wardrobe.length },
  ]
  const signOptions = [{ value: "none", label: "--" }, ...SIGNS.map((s) => ({ value: s, label: cap(s) }))]

  return (
    <>
      <search>
        {editing ? (
          ORDER.map((p) => (
            <Filter
              key={p}
              disabled={busy}
              label={cap(p)}
              options={signOptions}
              value={file.chart[p] ?? "none"}
              onValueChange={(next) => {
                void setSign(p, next)
              }}
            />
          ))
        ) : (
          <>
            <Filter
              label="Theme"
              options={themeOptions}
              value={theme}
              onValueChange={(next) => {
                writeParams({ theme: next })
              }}
            />
            <Filter
              label="From"
              options={fromOptions}
              value={from}
              onValueChange={(next) => {
                writeParams({ from: next === "foryou" ? null : next })
              }}
            />
          </>
        )}
        {editable ? (
          <menu aria-label="Chart">
            <li>
              <button type="button" disabled={busy} onClick={editing ? done : () => setEditing(true)}>
                {editing ? "Done" : "Edit chart"}
              </button>
            </li>
          </menu>
        ) : null}
        {editing ? (
          <p>
            Your signs for each placement. Venus counts most (35 %), then Rising (25 %), Sun (20 %), Mars and Moon (10 %
            each). Rack stores the signs only. Each change ranks For you again.
          </p>
        ) : (
          // One theme's words at a time, so the cards stay near the top on a phone.
          <p>
            {theme === "all"
              ? "Each card fits the theme it names. Choose a theme to see its colors, fabrics, cuts and designer themes."
              : themes.map(themeLine).join(" ")}
          </p>
        )}
        {busy ? <p role="status">Saving your chart and updating For you…</p> : null}
        {error ? <p role="alert">{error}</p> : null}
      </search>
      <main id="content" tabIndex={-1}>
        {!placed.length ? (
          <p>
            {editable
              ? "No chart yet. Choose a sign for each placement you know."
              : "No chart yet. Run: just rack chart set venus <sign>"}
          </p>
        ) : from === "foryou" ? (
          forYou.length ? (
            <ul>
              {forYou.map((item, i) => (
                <li key={item.url}>
                  <Card item={item} priority={i < 10} />
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing in For you fits this theme strongly.</p>
          )
        ) : wardrobe.length ? (
          <ul>
            {wardrobe.map(({ piece, best }, i) => (
              <li key={piece.id}>
                <article>
                  {webUrl(piece.photo, true) ? (
                    <img src={webUrl(piece.photo, true)} alt="" loading={i < 10 ? "eager" : "lazy"} draggable={false} />
                  ) : null}
                  <b translate="no">{piece.brand}</b>
                  <span translate="no">{piece.name}</span>
                  <span>{badgeText(best.placement, best.words)}</span>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing in your wardrobe fits this theme strongly.</p>
        )}
      </main>
    </>
  )
}

export { ChartView }
