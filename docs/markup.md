# The micro markup contract

Apps write semantic HTML and UI SDK parts. Style packages (`packages/style-*`) style only these patterns. The contract has no class names and no invented `data-*` attributes. A style may target:

1. HTML elements and their nesting.
2. ARIA roles and states: `role="note"`, `role="region"`, `aria-disabled`.
3. UI SDK parts and states: `[data-slot="…"]`, `[data-checked]`, `[data-open]`, `[data-starting-style]` and the rest.
4. One id: `#content`, the target of the skip link.

`just contract` fails on a class selector or on a `data-slot` that UI SDK does not render.

## Page

```html
<a href="#content">Skip to content</a>
<header>
  <h1>Rack</h1>
  <!-- Views are links, not a filter: a real href, aria-current on the current one -->
  <nav aria-label="Views">
    <a href="/" aria-current="page">For you <small>72</small></a>
    <a href="/?view=picks">Picks <small>28</small></a>
  </nav>
  <p>28 pieces · checked … · USD</p>
</header>
<search>
  <!-- Field + SegmentedControl, once per filter -->
  <div data-slot="field">
    <label data-slot="field-label">Type</label>
    <div data-slot="segmented-control">
      <span data-slot="segmented-control-indicator"></span>
      <button data-slot="segmented-control-item" data-checked>All <small>28</small></button>
    </div>
  </div>
  <!-- Optional: data actions (import, export). They sit apart from the filters; links look like buttons -->
  <menu aria-label="Catalog file">
    <li><button data-slot="file-input-trigger">Import…</button></li>
    <li><a href="data:…" download="wardrobe.json">Export JSON</a></li>
  </menu>
  <p>Legend text</p>
  <p role="alert">An error, on its own line</p>
</search>
<main id="content" tabindex="-1">
  <ul>
    …cards…
  </ul>
  <!-- or, when nothing matches -->
  <p>Nothing in this view.</p>
</main>
```

## Card

A card is a dialog trigger, a link, or (read only) an article. A button allows phrasing content only, so every card holds an image and one `span` per line. A card without an image shows a "No photo" square.

```html
<li>
  <button data-slot="dialog-trigger">
    <img src="…" alt="" />
    <b translate="no">Brand</b>
    <span translate="no">Name</span>
    <span><data value="738">$738</data> <s>$1,135</s> -35%</span>
    <span>US 33 · 2 LEFT</span>
    <span>JEANS · ITALY · FW26</span>
    <span><mark>Saved</mark><strong>! Fit</strong></span>
  </button>
</li>
```

A link card opens another site in a new tab:

```html
<li>
  <a href="https://www.ssense.com/…" target="_blank" rel="noreferrer">
    <img src="…" alt="" />
    <b translate="no">Brand</b>
    <span translate="no">Name</span>
    <span>…price…</span>
    <span>US 33 · FITS YOU</span>
  </a>
</li>
```

A read-only card is an `article`. It can hold several links, such as store links, in one `span`:

```html
<li>
  <article>
    <img src="…" alt="" />
    <b>Title</b>
    <span>Author</span>
    <span
      ><a href="…" target="_blank">Amazon&nbsp;<span aria-hidden="true">↗</span></a>
      <a href="…" target="_blank">Bookshop&nbsp;<span aria-hidden="true">↗</span></a></span
    >
    <span><mark>Free online</mark></span>
  </article>
</li>
```

`mark` is a status flag. `strong` is a warning flag.

## Data table

A table in `main` sits in a scrolling region. The first cell of a row is its name: a `th`. It may hold a link and a `small` second line. A cell of several links is a `ul`. It reads from the left and wraps between links, never inside one. A cell with one link also reads from the left. Other cells hold numbers and read from the right. The last cell is prose that wraps. On a phone, names and link cells wrap, and each link in a row is a 44 px tap target.

```html
<main id="content" tabindex="-1">
  <div role="region" aria-label="Books" tabindex="0">
    <table>
      <caption>
        Where to get each book
      </caption>
      <thead>
        <tr>
          <th scope="col">Book</th>
          <th scope="col">Where</th>
          <th scope="col">Lists</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">
            <a href="…" target="_blank"><cite>Title</cite></a
            ><br /><small>Author</small>
          </th>
          <td>
            <ul>
              <li>
                <a href="…" target="_blank">Amazon <span aria-hidden="true">↗</span></a>
              </li>
              <li>
                <a href="…" target="_blank">Bookshop <span aria-hidden="true">↗</span></a>
              </li>
            </ul>
          </td>
          <td>
            <ul>
              <li><a href="…" target="_blank">07 List name</a></li>
            </ul>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</main>
```

A `mark` in a row header identifies the selected size and inverts the row. A `mark` in a data cell identifies a status. An `s` dims the row.

## Detail sheet

```html
<div data-slot="dialog-backdrop"></div>
<div data-slot="dialog-content">
  <header>
    <nav aria-label="Pieces"><button>‹</button><output>01/28</output><button>›</button></nav>
    <p><kbd>←</kbd> <kbd>→</kbd> previous / next</p>
    <button data-slot="dialog-close">Close <kbd>Esc</kbd></button>
  </header>
  <article>
    <figure>
      <!-- Carousel: carousel > carousel-viewport > carousel-content > carousel-item > img,
                 then nav > carousel-previous + output + carousel-next.
                 Or one <img>, or nothing for "No photo" -->
    </figure>
    <section>
      <hgroup>
        <p translate="no">Brand</p>
        <h2 data-slot="dialog-title">Name</h2>
      </hgroup>
      <hr />
      <dl>
        <div>
          <dt>Price</dt>
          <dd>…</dd>
        </div>
      </dl>
      <aside role="note">A note</aside>
      <aside role="note"><strong>! A warning</strong></aside>
      <p>
        <a href="…" target="_blank">Open on SSENSE <span aria-hidden="true">↗</span></a>
      </p>
      <div role="region" aria-label="Sizes" tabindex="0">
        <table>
          <caption>
            …
          </caption>
          <thead>
            …
          </thead>
          <tbody>
            <tr>
              <th scope="row"><mark>US 33</mark></th>
              …
            </tr>
            <!-- your size -->
            <tr>
              <th scope="row"><s>US 28</s></th>
              …
            </tr>
            <!-- sold out -->
          </tbody>
          <tfoot>
            …comparison rows…
          </tfoot>
        </table>
      </div>
      <p><small>A side note</small></p>
      <ul>
        <li>A feature</li>
      </ul>
    </section>
  </article>
</div>
```

`nav:has(> output)` is a pager: previous, status, next. The sheet and the carousel use it.

## Row action

A row in a table in `main` can carry one action, such as Block: a `button` after the name, in the name's cell, or alone in the row's last cell. Rack's Brands and Block views use it. It shows only when the action can run.

```html
<td>
  <a href="…" target="_blank">Name</a><mark>New</mark><button type="button" aria-label="Block Name">Block</button>
</td>
```

## Write a new style

1. Copy `packages/style-micrographics` to `packages/style-<name>` and rename it in `package.json`.
2. Change `tokens.css` first: colors, fonts, sizes. Then change `base.css` and `patterns.css`.
3. Import it in `apps/kit/src/main.tsx` in place of `@micro/style-micrographics`, and check every pattern in Kit.
4. Import it in `apps/rack/src/main.tsx` the same way.
5. Run `just check`.
