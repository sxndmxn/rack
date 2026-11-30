import { bestTheme, PLACEMENTS, type Placement, SIGNS, type Theme } from "@micro/recommender/chart"
import { useState } from "react"
import { badgeText } from "../badge"
import { catalog, changeChart, type ChartFile, chartFile, editable, foryou, markStale } from "../data"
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

const owned = (catalog?.pieces ?? []).filter((p) => p.status !== "returned" && p.status !== "sold")

function ChartView() {
  const [file, setFile] = useState<ChartFile>(chartFile ?? { chart: {}, themes: [] })
  const [editing, setEditing] = useState(() => editable && !(chartFile?.themes.length ?? 0))
  const [changed, setChanged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const placed = ORDER.filter((p) => file.chart[p])
  const [theme, setTheme] = useState<"all" | Placement>(() => readParam("theme", ["all", ...placed] as const))
  const [from, setFrom] = useState<From>(() => readParam("from", ["foryou", "wardrobe"] as const))

  const setSign = async (placement: Placement, sign: string) => {
    setBusy(true)
    const reply = await changeChart(placement, sign)
    setBusy(false)
    if (reply.error || !reply.list) {
      setError(reply.error ?? "Rack's server sent no chart.")
      return
    }
    setError(null)
    setFile(reply.list)
    setChanged(true)
    // For you was ranked again on disk: other views load fresh from now on.
    markStale()
  }
  // For you was ranked again on disk, so the page loads it fresh.
  const done = () => (changed ? location.reload() : setEditing(false))

  const themes = file.themes.filter((t) => theme === "all" || t.placement === theme)
  const forYou = (foryou?.items ?? []).filter((i) => i.chart && (theme === "all" || i.chart.placement === theme))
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
              label={cap(p)}
              options={signOptions}
              value={file.chart[p] ?? "none"}
              onValueChange={(next) => {
                if (!busy) void setSign(p, next)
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
                setTheme(next)
                writeParams({ theme: next })
              }}
            />
            <Filter
              label="From"
              options={fromOptions}
              value={from}
              onValueChange={(next) => {
                setFrom(next)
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
            {wardrobe.map(({ piece, best }) => (
              <li key={piece.id}>
                <article>
                  {piece.photo ? <img src={piece.photo} alt="" loading="lazy" draggable={false} /> : null}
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
