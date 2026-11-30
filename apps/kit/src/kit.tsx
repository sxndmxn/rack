import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
} from "@ui-sdk/react/carousel"
import {
  createDialogController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { useState } from "react"

// Every pattern in docs/markup.md, with sample data. Kit imports nothing from Rack.

// photos: a carousel by default, or one photo, or none (the "No photo" card and sheet).
type Sample = {
  id: string
  brand: string
  name: string
  now: number
  regular: number
  saved?: boolean
  warn?: boolean
  photos?: "one" | "none"
}

const SAMPLES: Sample[] = [
  { id: "a", brand: "Brand One", name: "Straight Jeans", now: 420, regular: 600 },
  {
    id: "b",
    brand: "Brand Two With A Long Name",
    name: "Leather Jacket",
    now: 1200,
    regular: 1200,
    saved: true,
    photos: "one",
  },
  { id: "c", brand: "Brand Three", name: "Wide Trousers In A Long Product Name", now: 310, regular: 520, warn: true },
  {
    id: "d",
    brand: "Brand Four",
    name: "Derby Shoes",
    now: 880,
    regular: 1100,
    saved: true,
    warn: true,
    photos: "none",
  },
]

const photo = (label: string, tone: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500"><rect width="400" height="500" fill="${tone}"/><text x="200" y="260" font-family="monospace" font-size="28" text-anchor="middle" fill="#000">${label}</text></svg>`,
  )}`

const usd = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 })
const pad = (n: number) => String(n).padStart(2, "0")

function Price({ now, regular }: { now: number; regular: number }) {
  const off = regular > now ? Math.round((1 - now / regular) * 100) : 0
  return (
    <>
      <data value={now}>{usd.format(now)}</data>
      {off ? (
        <>
          {" "}
          <s>{usd.format(regular)}</s> -{off}%
        </>
      ) : null}
    </>
  )
}

function Segments<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: [T, string, number?][]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <SegmentedControl<T> value={value} onValueChange={(next) => next !== null && onChange(next)}>
        <SegmentedControlIndicator />
        {options.map(([v, text, count]) => (
          <SegmentedControlItem key={v} value={v}>
            {text}
            {count === undefined ? null : <small>{pad(count)}</small>}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </Field>
  )
}

function Detail({
  sample,
  index,
  total,
  onStep,
}: {
  sample: Sample
  index: number
  total: number
  onStep: (by: number) => void
}) {
  const [page, setPage] = useState(1)
  const photos = [photo("PHOTO 1", "#eeeeee"), photo("PHOTO 2", "#dddddd")]
  return (
    <>
      <header>
        <nav aria-label="Pieces">
          <button type="button" aria-label="Previous piece" onClick={() => onStep(-1)}>
            {"<"}
          </button>
          <output>
            {pad(index + 1)}/{pad(total)}
          </output>
          <button type="button" aria-label="Next piece" onClick={() => onStep(1)}>
            {">"}
          </button>
        </nav>
        <p>
          <kbd>←</kbd> <kbd>→</kbd> previous / next
        </p>
        <DialogClose>
          Close <kbd>Esc</kbd>
        </DialogClose>
      </header>
      <article>
        <figure>
          {sample.photos === "none" ? null : sample.photos === "one" ? (
            <img src={photos[0]} alt="Sample photo 1" />
          ) : (
            <Carousel aria-label="Photos" page={page} onPageChange={setPage}>
              <CarouselViewport>
                <CarouselContent>
                  {photos.map((src, i) => (
                    <CarouselItem key={src} aria-label={`Photo ${i + 1}`}>
                      <img src={src} alt={`Sample photo ${i + 1}`} />
                    </CarouselItem>
                  ))}
                </CarouselContent>
              </CarouselViewport>
              <nav aria-label="Photos">
                <CarouselPrevious aria-label="Previous photo">{"<"}</CarouselPrevious>
                <output>
                  {pad(page)}/{pad(photos.length)}
                </output>
                <CarouselNext aria-label="Next photo">{">"}</CarouselNext>
              </nav>
            </Carousel>
          )}
        </figure>
        <section>
          <hgroup>
            <p translate="no">{sample.brand}</p>
            <DialogTitle translate="no">{sample.name}</DialogTitle>
          </hgroup>
          <hr />
          <dl>
            <div>
              <dt>Price</dt>
              <dd>
                <Price now={sample.now} regular={sample.regular} />
              </dd>
            </div>
            <div>
              <dt>Your size</dt>
              <dd>M · 2 LEFT</dd>
            </div>
          </dl>
          {sample.warn ? (
            <aside role="note">
              <strong>! A warning note in solid tone.</strong>
            </aside>
          ) : (
            <aside role="note">A plain note.</aside>
          )}
          <p>
            <a
              href="https://example.com/"
              target="_blank"
              rel="noreferrer"
              aria-label="Open the product page (opens in a new tab)"
            >
              Open the product page <span aria-hidden="true">↗</span>
            </a>
          </p>
          <hr />
          <dl>
            <div>
              <dt>Type</dt>
              <dd>JEANS</dd>
            </div>
            <div>
              <dt>Made in</dt>
              <dd>Italy</dd>
            </div>
          </dl>
          <hr />
          <div role="region" aria-label="Sizes" tabIndex={0}>
            <table>
              <caption>Measurements, cm, laid flat</caption>
              <thead>
                <tr>
                  <th scope="col">Size</th>
                  <th scope="col">Waist</th>
                  <th scope="col">Rise</th>
                  <th scope="col">Stock</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    <s>S</s>
                  </th>
                  <td>40</td>
                  <td>35</td>
                  <td>--</td>
                </tr>
                <tr>
                  <th scope="row">
                    <mark>M</mark>
                  </th>
                  <td>42</td>
                  <td>36</td>
                  <td>2</td>
                </tr>
                <tr>
                  <th scope="row">L</th>
                  <td>44</td>
                  <td>37</td>
                  <td>4</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Yours</th>
                  <td>43</td>
                  <td>37</td>
                  <td />
                </tr>
                <tr>
                  <th scope="row">M vs yours</th>
                  <td>-1</td>
                  <td>-1</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          <p>
            <small>A side note in small text.</small>
          </p>
          <hr />
          <p>A summary paragraph.</p>
          <ul>
            <li>A feature</li>
            <li>Another feature</li>
          </ul>
        </section>
      </article>
    </>
  )
}

function Kit() {
  const [view, setView] = useState<"all" | "saved" | "table" | "none">("all")
  const [sheet] = useState(() => createDialogController<Sample>())
  const [savedBooks, setSavedBooks] = useState<string[]>([])
  const saveBook = (title: string) =>
    setSavedBooks((books) => (books.includes(title) ? books.filter((book) => book !== title) : [...books, title]))
  const open = new URLSearchParams(location.search).has("open")
  const shown = SAMPLES.filter((s) => view === "all" || (view === "saved" && s.saved))
  const sequence = shown.length ? shown : SAMPLES
  const step = (by: number) => {
    const current = sheet.getPayload() ?? sequence[0]
    const index = sequence.findIndex((s) => s.id === current?.id)
    const next = sequence[(index + by + sequence.length) % sequence.length]
    if (next) void sheet.open({ payload: next })
  }
  return (
    <>
      <a href="#content">Skip to content</a>
      <header>
        <h1>Kit</h1>
        <nav aria-label="Views">
          <a href="?" aria-current={open ? undefined : "page"}>
            Patterns<small>{String(SAMPLES.length).padStart(2, "0")}</small>
          </a>
          <a href="?open" aria-current={open ? "page" : undefined}>
            Sheet open
          </a>
        </nav>
        <p>Every pattern in docs/markup.md</p>
      </header>
      <search>
        <Segments
          label="Show"
          options={[
            ["all", "All", SAMPLES.length],
            ["saved", "Saved", SAMPLES.filter((s) => s.saved).length],
            ["table", "Table", 2],
            ["none", "Empty", 0],
          ]}
          value={view}
          onChange={setView}
        />
        <menu aria-label="Actions">
          <li>
            <button type="button">Import…</button>
          </li>
          <li>
            <a href="data:text/plain;charset=utf-8,kit" download="kit.txt">
              Export
            </a>
          </li>
        </menu>
        <p>With a menu, the legend takes its own line.</p>
      </search>
      <main id="content" tabIndex={-1}>
        {view === "table" ? (
          <div role="region" aria-label="Books" tabIndex={0}>
            <table>
              <caption>Data table</caption>
              <thead>
                <tr>
                  <th scope="col">Book</th>
                  <th scope="col">Where</th>
                  <th scope="col">Lists</th>
                  <th scope="col">Save</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    <a href="https://openlibrary.org" target="_blank" rel="noreferrer">
                      <cite>A Long Title That Wraps on a Phone</cite>
                    </a>
                    <br />
                    <small>Author Name</small>
                  </th>
                  <td>
                    <ul>
                      <li>
                        <a href="https://www.amazon.com" target="_blank" rel="noreferrer">
                          Amazon<span aria-hidden="true"> ↗</span>
                        </a>
                      </li>
                      <li>
                        <a href="https://bookshop.org" target="_blank" rel="noreferrer">
                          Bookshop<span aria-hidden="true"> ↗</span>
                        </a>
                      </li>
                    </ul>
                  </td>
                  <td>
                    <a href="https://x.com" target="_blank" rel="noreferrer">
                      07 List name
                    </a>
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-pressed={savedBooks.includes("Title")}
                      aria-label="Save the sample title"
                      onClick={() => saveBook("Title")}
                    >
                      Save
                    </button>
                  </td>
                </tr>
                <tr>
                  <th scope="row">
                    <cite>No record</cite>
                    <br />
                    <small>Author not shown</small>
                  </th>
                  <td>
                    <a href="https://www.abebooks.com" target="_blank" rel="noreferrer">
                      AbeBooks<span aria-hidden="true"> ↗</span>
                    </a>
                  </td>
                  <td>Reading list</td>
                  <td>
                    <button
                      type="button"
                      aria-pressed={savedBooks.includes("No record")}
                      aria-label="Save No record"
                      onClick={() => saveBook("No record")}
                    >
                      Save
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : view !== "none" && shown.length ? (
          <ul>
            {shown.map((s, i) => (
              <li key={s.id}>
                <DialogTrigger controller={sheet} payload={s}>
                  {s.photos === "none" ? null : <img src={photo(`PHOTO ${i + 1}`, "#eeeeee")} alt="" />}
                  <b translate="no">{s.brand}</b>
                  <span translate="no">{s.name}</span>
                  <span>
                    <Price now={s.now} regular={s.regular} />
                  </span>
                  <span>M · 2 LEFT</span>
                  <span>JEANS · ITALY · FW26</span>
                  <span>{s.warn ? "WAIST +3 VS YOURS" : "FITS YOURS"}</span>
                  {s.saved || s.warn ? (
                    <span>
                      {s.saved ? <mark>Saved</mark> : null}
                      {s.warn ? <strong>! Fit</strong> : null}
                    </span>
                  ) : null}
                </DialogTrigger>
              </li>
            ))}
            {view === "all" ? (
              <>
                <li>
                  <article>
                    <b>Sample book</b>
                    <span>Sample author</span>
                    <span>
                      <a
                        href="https://openlibrary.org/"
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open Library (opens in a new tab)"
                      >
                        Open Library ↗
                      </a>
                    </span>
                  </article>
                </li>
                <li>
                  <a href="https://www.ssense.com/en-us/men" target="_blank" rel="noreferrer">
                    <img src={photo("LINK", "#eeeeee")} alt="" />
                    <b translate="no">Link card</b>
                    <span translate="no">Opens another site in a new tab</span>
                    <span>
                      <Price now={240} regular={480} />
                    </span>
                    <span>US 33 · FITS YOU</span>
                  </a>
                </li>
              </>
            ) : null}
          </ul>
        ) : (
          <p>Nothing in this view.</p>
        )}
      </main>
      <Dialog controller={sheet} defaultOpen={open}>
        <DialogBackdrop />
        <DialogContent<Sample>
          initialFocus="content"
          onKeyDown={(event) => {
            if (event.target instanceof Element && event.target.closest('[data-slot="carousel-viewport"]')) return
            if (event.key === "ArrowLeft") step(-1)
            if (event.key === "ArrowRight") step(1)
          }}
        >
          {(state) => {
            const sample = state.payload ?? SAMPLES[0]
            if (!sample) return null
            return (
              <Detail
                key={sample.id}
                sample={sample}
                index={sequence.findIndex((s) => s.id === sample.id)}
                total={sequence.length}
                onStep={step}
              />
            )
          }}
        </DialogContent>
      </Dialog>
    </>
  )
}

export { Kit }
