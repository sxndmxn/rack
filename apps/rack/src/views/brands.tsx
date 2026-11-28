import type { ReactNode } from "react"
import { brands } from "../data"

function Brands({ switcher }: { switcher: ReactNode }) {
  const pct = (n: number) => `${Math.round(n * 100)}`
  const attributeOnly = brands?.attributeOnly ?? true
  return (
    <>
      <search>
        {switcher}
        <p>
          {!brands
            ? "No scores yet. Run: just rack brands"
            : brands.attributeOnly
              ? "Score = how close each brand's pieces are to your wardrobe (kinds, colors, fabrics, cut, price). SSENSE recommendations were not readable, so they are left out."
              : "Score = 70 % how close each brand's pieces are to your wardrobe + 30 % how often SSENSE recommends it next to pieces you own."}
        </p>
      </search>
      <main id="content" tabIndex={-1}>
        {brands?.brands.length ? (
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
                  <th scope="col">Why</th>
                </tr>
              </thead>
              <tbody>
                {brands.brands.map((b, i) => (
                  <tr key={b.slug}>
                    <th scope="row">{i + 1}</th>
                    <td>
                      <a href={`https://www.ssense.com/en-us/men/designers/${b.slug}`} target="_blank" rel="noreferrer" translate="no">
                        {b.name}
                      </a>
                      {b.isNew ? <mark>New</mark> : null}
                      {b.owned ? <small> owned</small> : null}
                    </td>
                    <td>{pct(b.score)}</td>
                    <td>{pct(b.attribute)}</td>
                    <td>{attributeOnly ? "--" : pct(b.corec)}</td>
                    <td>{b.reasons.join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Nothing scored yet.</p>
        )}
      </main>
    </>
  )
}

export { Brands }
