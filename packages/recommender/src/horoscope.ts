// `rack chart`: your birth-chart placements, kept in profile.json under "chart". A change ranks For you again and
// writes apps/rack/public/data/chart.json for Rack's Chart view and card badges.
// `rack chart --json` prints the chart and its themes.

import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { type Chart, PLACEMENTS, type Placement, SIGNS, type Sign, themesOf } from "./chart.ts"
import { DATA, PUBLIC, ranked, save, saveForYou } from "./commands.ts"
import { loadProfile, PROFILE } from "./profile.ts"
import { print } from "./out.ts"

const USE = `Use: rack chart [--json], rack chart set <placement> <sign> ..., or rack chart clear [<placement> ...]
  placements: ${Object.keys(PLACEMENTS).join(", ")}
  signs: ${SIGNS.join(", ")}`

const show = (chart: Chart) => {
  const lines = themesOf(chart).map(
    (t) =>
      `${t.placement} ${t.sign} (${Math.round(t.weight * 100)} %): ${[...t.colors, ...t.fabrics, ...t.cuts, ...t.themes].join(", ")}. ${t.mood}.`,
  )
  return lines.length ? lines.join("\n") : "No chart yet. Example: rack chart set venus scorpio rising capricorn"
}

function horoscope(args: string[]) {
  const json = args.includes("--json")
  const [action, ...rest] = args.filter((a) => a !== "--json")
  const profile = loadProfile()
  const chart: Chart = { ...profile.chart }
  if (action === "set") {
    if (!rest.length || rest.length % 2) throw new Error(USE)
    for (let i = 0; i < rest.length; i += 2) {
      const placement = (rest[i] ?? "").toLowerCase()
      const sign = (rest[i + 1] ?? "").toLowerCase()
      if (!(placement in PLACEMENTS)) throw new Error(`Unknown placement "${rest[i]}". ${USE}`)
      if (!(SIGNS as readonly string[]).includes(sign)) throw new Error(`Unknown sign "${rest[i + 1]}". ${USE}`)
      chart[placement as Placement] = sign as Sign
    }
  } else if (action === "clear") {
    for (const name of rest.length ? rest : Object.keys(PLACEMENTS)) {
      if (!(name.toLowerCase() in PLACEMENTS)) throw new Error(`Unknown placement "${name}". ${USE}`)
      delete chart[name.toLowerCase() as Placement]
    }
  } else if (action !== undefined) throw new Error(USE)

  if (action !== undefined) {
    const raw = JSON.parse(readFileSync(PROFILE, "utf8")) as { chart?: Chart }
    raw.chart = chart
    writeFileSync(PROFILE, `${JSON.stringify(raw, null, 2)}\n`)
    save(resolve(PUBLIC, "chart.json"), { chart, themes: themesOf(chart) })
    // Before the first scan there is nothing to rank: the chart counts from the next `rack rank`.
    let line = "For you uses it after: just rack refresh"
    if (existsSync(resolve(DATA, "candidates.json"))) {
      const { checkedAt, rows } = ranked(false)
      line = `For you ranked again: ${saveForYou(checkedAt, rows)} pieces.`
    }
    if (!json) print(`${show(chart)}\n${line}`)
  } else if (!json) print(show(chart))
  if (json) print(JSON.stringify({ chart, themes: themesOf(chart) }))
}

export { horoscope }
