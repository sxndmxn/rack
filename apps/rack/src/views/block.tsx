import { useState } from "react"
import { type BlockList, changeBlock, markStale } from "../data"
import { Filter } from "../filter"
import { readParam, writeParams } from "../url"

// The block list: designers, countries of origin and colors Rack never recommends. Changes go through the dev
// server's API to profile.json, so this view exists only under `just dev`.
type Show = "designers" | "countries" | "colors"
type What = "designer" | "origin" | "color"

const EMPTY: BlockList = { designers: [], origins: [], colors: [], countries: [], palette: [] }

// Color families are lowercase words in the data: "black". Countries already start with a capital.
const label = (name: string) => name.charAt(0).toUpperCase() + name.slice(1)

// Every country and color from the last scan, plus blocked ones the scan no longer has, most pieces first.
function rowsOf(counted: BlockList["countries"], blocked: string[]) {
  const rows = new Map<string, { name: string; pieces: number }>()
  for (const row of [...counted, ...blocked.map((name) => ({ name, pieces: 0 }))]) {
    const key = row.name.toLowerCase()
    const previous = rows.get(key)
    if (previous) previous.pieces += row.pieces
    else rows.set(key, { ...row })
  }
  return [...rows.values()].toSorted((a, b) => b.pieces - a.pieces || a.name.localeCompare(b.name))
}

function Block({ list: current, onChange }: { list: BlockList | null; onChange: (list: BlockList) => void }) {
  const list = current ?? EMPTY
  const show = readParam("show", ["designers", "countries", "colors"] as const)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const change = async (action: "add" | "remove", what: What, name: string) => {
    setBusy(true)
    const reply = await changeBlock(action, what, name)
    setBusy(false)
    if (reply.error || !reply.list) {
      setError(reply.error ?? "Rack's server sent no list.")
      return
    }
    setError(null)
    onChange(reply.list)
    setNote(reply.messages?.at(-1) ?? null)
    markStale()
  }

  const countries = rowsOf(list.countries, list.origins)
  const colors = rowsOf(list.palette, list.colors)
  const shows: { value: Show; label: string; count: number }[] = [
    { value: "designers", label: "Designers", count: list.designers.length },
    { value: "countries", label: "Countries", count: list.origins.length },
    { value: "colors", label: "Colors", count: list.colors.length },
  ]
  const chooseShow = (next: Show) => {
    writeParams({ show: next === "designers" ? null : next })
  }

  // A row per value: the name, the pieces in the last scan, and the button that blocks or unblocks it.
  const table = (caption: string, what: What, rows: { name: string; pieces: number }[], blocked: string[]) => (
    <div role="region" aria-label={caption} tabIndex={0}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{what === "origin" ? "Made in" : "Color"}</th>
            <th scope="col">Pieces</th>
            <th scope="col">Block</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const on = blocked.some((b) => b.toLowerCase() === r.name.toLowerCase())
            return (
              <tr key={r.name}>
                <th scope="row">{on ? <s>{label(r.name)}</s> : label(r.name)}</th>
                <td>{r.pieces}</td>
                <td>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`${on ? "Unblock" : "Block"} ${r.name}`}
                    onClick={() => void change(on ? "remove" : "add", what, r.name)}
                  >
                    {on ? "Unblock" : "Block"}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )

  return (
    <>
      <search>
        <Filter label="Show" options={shows} value={show} onValueChange={chooseShow} />
        <p>
          Blocked designers, countries and colors never reach For you or Brands. Block a designer from its row in
          Brands. Your own picks and wardrobe still show everything.
        </p>
        {note ? <p>{note}</p> : null}
        {error ? <p role="alert">{error}</p> : null}
      </search>
      <main id="content" tabIndex={-1}>
        {show === "designers" ? (
          list.designers.length ? (
            <div role="region" aria-label="Blocked designers" tabIndex={0}>
              <table>
                <caption>Blocked designers</caption>
                <thead>
                  <tr>
                    <th scope="col">Designer</th>
                    <th scope="col">Unblock</th>
                  </tr>
                </thead>
                <tbody>
                  {list.designers.map((d) => (
                    <tr key={d.slug}>
                      <th scope="row" translate="no">
                        <s>{d.name}</s>
                      </th>
                      <td>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Unblock ${d.name}`}
                          onClick={() => void change("remove", "designer", d.slug)}
                        >
                          Unblock
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>No designers blocked. Block one from its row in Brands.</p>
          )
        ) : show === "countries" ? (
          table("Countries of origin in the last scan", "origin", countries, list.origins)
        ) : (
          table("Colors in the last scan", "color", colors, list.colors)
        )}
      </main>
    </>
  )
}

export { Block }
