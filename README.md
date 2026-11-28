# micro

Behavior, markup and style are three separate layers. To restyle an app, you swap one CSS import.

| Layer | Where | What it does |
| --- | --- | --- |
| Behavior | [UI SDK](https://github.com/vercel-labs/ui) (`@ui-sdk/react`) | Headless parts: Dialog, SegmentedControl, Field, Carousel. Keyboard, focus and ARIA. |
| Markup | the apps | Plain semantic HTML and UI SDK parts, written to the contract in `docs/markup.md`. No classes, inline styles or CSS. |
| Style | `packages/style-*` | Pure CSS packages. They style HTML elements, ARIA roles and UI SDK `data-slot` states only. |

| Path | What it is |
| --- | --- |
| `apps/rack` | Rack: picks with photos, price, fabric, origin, measurements and fit; your wardrobe catalog; brand scores. |
| `packages/recommender` | The `rack` CLI: profile, Obsidian wardrobe catalog, fit engine, brand scorer, SSENSE readers. |
| `apps/kit` | Kit: every pattern in the markup contract, with sample data. Use it to build or check a style without Rack. |
| `packages/style-micrographics` | The default look: white on black, Departure Mono, 8 px cells, 1 px rules. From the Are.na board "2030 — Micrographics and New Wave". |

## Run the rack

1. Run `just install`.
2. Run `just dev`.
3. Open http://localhost:5178.

Click a piece to open it. Use the left and right arrow keys to go to the previous or next piece. Press Esc to close.

## Use it for yourself

The recommender (`packages/recommender`, the `rack` CLI) works for anyone. It needs Node 24, Chromium, and an SSENSE account.

1. Copy `profile.example.json` to `profile.json`. Set `vault` to the folder for your catalog notes. Under `garment`, lay a piece of each kind that fits you flat and enter its measurements in cm, as SSENSE measures them. If you have none, fill in `body` instead. Under `sizes`, list the size labels you wear.
2. Start Chromium with `chromium --remote-debugging-port=9223 --user-data-dir=$HOME/.cache/chromium-ssense https://www.ssense.com` and sign in. Every command only reads pages. None clicks, because the bag in that browser is live.
3. Run `just rack orders`, then `just rack catalog import all`. Read the report, then run it again with `--write`. Each piece becomes one note in your vault, with a `Wardrobe.base` table view. Add pieces by hand as notes with the same fields. To stop the import from recreating a note you deleted, add its name to `.rackignore` in that folder.
4. Run `just recommend`. It reads your wishlist, scores every SSENSE designer against your wardrobe, lists this season's pieces from your brands, and prints the best size of each for you.
5. Put the pieces you want in `apps/rack/picks.json`, then run `just pull` and `just rack catalog build`. Rack shows them with your wardrobe and brand scores.

`profile.json`, the CLI's `data/` folder and Rack's `public/data/` hold your personal data. Git ignores all three.

| Command | What it does |
| --- | --- |
| `just rack orders` | Reads your SSENSE orders and which ones you returned. |
| `just rack catalog import <orders\|md\|old-app\|all\|file>` | Shows what it would add to the catalog; `--write` writes the notes. |
| `just rack catalog build` | Copies the catalog (and local photos) to Rack. |
| `just rack catalog export --json\|--csv` | Prints the catalog. Rack can import the file. |
| `just rack wishlist` | Reads your wishlist and prints the kinds, colors, brands and sizes you save. |
| `just rack brands` | Scores every SSENSE designer against your wardrobe, with reasons, and flags new designers. |
| `just rack scan [brand ...]` | Lists this season's pieces from your brands and the top scored brands, with per-size measurements. |
| `just rack rank [kind] [brand]` | Prints the best size of each piece for you, and what to check. Writes the top 12 per kind to Rack's For you view. |
| `just pull` | Refreshes Rack's picks. |

To find labels SSENSE does not carry, ask an agent to use the `rack-discover` skill in `.claude/skills`. It writes leads with sources to `packages/recommender/data/leads.md` for you to review.

### How fit works

Waist and rise choose the size of a bottom. Chest and shoulder choose the size of a top. Inseam, hem, length and sleeve are the cut: Rack reports them but never uses them to choose. A top without its own reference uses your tee plus room: shirts 2 cm, knits 3 cm, outerwear 5 cm, flat. A piece with an elastic or drawstring waist uses your size labels, because a relaxed elastic waist measures small.

### How the brand score works

Each piece becomes features: kind, garment, color, fabric, cut words, price tier and origin. Your wardrobe, plus your wishlist at half weight, becomes a share of each feature. So does each brand, from its SSENSE listings. Features that almost every brand has count less. The score is how close the two are (cosine similarity). The reasons are the features where a brand is above the average brand and you have them too. The score blends this with SSENSE's own "You may also like" for every piece you own that has an SSENSE product link: how often SSENSE recommends a brand next to your pieces, not counting each piece's own brand. `weights` in `profile.json` set the mix (0.7 attributes, 0.3 SSENSE by default). The recommendations come from the same API the product page calls, and it answers for older pieces whose pages no longer load.

The season flag (FW26, SS27) comes from the first three SKU digits. That rule is an inference, not an SSENSE label.

## Change the look

Rack imports one style package at the top of `apps/rack/src/main.tsx`. To restyle Rack, import another one there. A second style, Post (stamps and a library card from the FW26 board), proved the swap and was then removed. It is in commit `101bde7`. To make a new style, follow "Write a new style" in `docs/markup.md`.

Every style package follows these rules:

1. It styles only the contract in `docs/markup.md`: elements, ARIA roles, UI SDK `data-slot` and state attributes, and `#content`. No class selectors. `just contract` checks this against the slots in `@ui-sdk/core/web.css`.
2. It brings its own fonts with their licenses. Micrographics uses Departure Mono (SIL OFL 1.1).
3. Its colors come from a reference the user picked, not from a stock palette. It states the contrast of its text colors in `tokens.css`. Text is 4.5:1 or more.
4. It follows Vercel's Web Interface Guidelines (`docs/web-interface-guidelines.md`, MIT, vendored): visible focus, 44 px targets on touch screens, tabular numbers, and no motion when reduced motion is on.

## Check

Run `just check`. It runs the typecheck, fails on any `useEffect`, checks every style against the contract, and fails if Rack holds any styling. TypeScript is strict, with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noImplicitOverride` and `noFallthroughCasesInSwitch`. Then look at the app in a browser at desktop and phone widths.

Rack has four views, in the header: For you (the ranked scan; each card opens SSENSE), Picks (your shortlist from `apps/rack/picks.json`), Wardrobe (the catalog; each card opens its details) and Brands (new to you by default).

The URL keeps the view: `?view=picks&type=bottoms&sort=price&piece=<SKU>` opens that piece, and `?view=brands&show=owned` lists the brands you own.
