# Rack

Rack is your SSENSE wardrobe on one page. It reads your SSENSE orders into a catalog, finds your size in every piece from your measurements, and ranks this season's pieces for you.

Rack has six views.

| View     | What it shows                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| For you  | This season's best pieces in your size, ranked. Each card opens SSENSE in a new tab.                            |
| Picks    | Your shortlist from `apps/rack/picks.json`, with photos, price, fabric, origin and fit.                         |
| Wardrobe | Your catalog. Click a piece to see its details. Import and export are at the end of the filter row.             |
| Brands   | SSENSE designers scored against your wardrobe. New to you by default.                                           |
| Chart    | Your birth chart's style themes and the pieces that fit them. Shown when you have a chart, or under `just dev`. |
| Block    | The designers, countries of origin and colors Rack never recommends. Only under `just dev`.                     |

For you, Picks and Wardrobe also filter by fabric: cotton, denim, leather, wool, linen, silk and viscose, or synthetic. Each piece counts as its main cloth, so a jean with 3 % elastane is denim and a cotton jacket with a polyester lining is cotton. They also filter by color, from SSENSE's supplier color or the name.

Every command only reads SSENSE pages. Nothing clicks, adds to the bag or buys.

## What you need

Rack runs on macOS and Linux. Windows is not tested.

| Tool               | Why                                  | macOS                          | Arch Linux                                  |
| ------------------ | ------------------------------------ | ------------------------------ | ------------------------------------------- |
| git                | Gets the code                        | `brew install git`             | `sudo pacman -S git`                        |
| Node 24 or newer   | Runs the `rack` command              | `brew install node`            | `sudo pacman -S nodejs`                     |
| Bun                | Installs packages and runs the app   | `brew install oven-sh/bun/bun` | `curl -fsSL https://bun.sh/install \| bash` |
| just               | Runs the commands in `justfile`      | `brew install just`            | `sudo pacman -S just`                       |
| Chrome or Chromium | Reads SSENSE while you are signed in | Google Chrome                  | `sudo pacman -S chromium`                   |
| An SSENSE account  | Your orders and wishlist             |                                |                                             |

On macOS, install Homebrew first from https://brew.sh. Check the Node version with `node --version`.

## Set up Rack

1. Get the code and install it:

   ```sh
   git clone https://github.com/sxndmxn/rack
   cd rack
   just install
   ```

2. Open the SSENSE browser. Rack reads SSENSE through a separate Chrome window, on port 9223, with its own profile folder.

   On macOS:

   ```sh
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9223 --user-data-dir="$HOME/.cache/chrome-ssense" https://www.ssense.com
   ```

   On Linux:

   ```sh
   chromium --remote-debugging-port=9223 --user-data-dir="$HOME/.cache/chromium-ssense" https://www.ssense.com
   ```

   Sign in to SSENSE in that window. It remembers you next time. Keep the window open while you use Rack. Run the commands below in a second terminal.

3. Tell Rack about you:

   ```sh
   just rack setup
   ```

   It asks a few questions: women's or men's, where to keep your wardrobe notes, your sizes, and the designers you love. For your best fit, paste the SSENSE link of your best-fitting pants and of your best-fitting top, then choose the size you own. Rack reads their measurements from SSENSE's size chart. If a piece is not on SSENSE, type its measurements instead (see "Measure your best fit").

4. Read your orders and rank this season for you:

   ```sh
   just rack refresh
   ```

   It runs every step in order and prints one line for each:

   1. It reads your SSENSE orders.
   2. It writes one Markdown note per piece you bought into your wardrobe folder.
   3. It copies your wardrobe to Rack.
   4. It reads your wishlist.
   5. It scores every SSENSE designer against your wardrobe.
   6. It lists this season's pieces from your brands.
   7. It finds your size in each.

   The first run reads every SSENSE designer. It took about 10 minutes in our test, and later runs are faster. The full output goes to `packages/recommender/data/refresh.log`. If a step fails, `refresh` shows the last lines of that log and what to fix.

   The wardrobe folder also gets a `Wardrobe.base` table for Obsidian, but you do not need Obsidian. Pieces you returned get the status "returned" and do not show in the Wardrobe view.

5. Open Rack:

   ```sh
   just dev
   ```

   Open http://localhost:5178.

6. Add picks. This step is optional. Copy the link of an SSENSE piece you like, then:

   ```sh
   just rack pick add <SSENSE link>
   just pull
   ```

   Rack chooses your best size. To choose the size yourself, add it after the link, for example `just rack pick add <link> "FR 36"`. `just rack pick remove <link>` removes a piece, and `just rack pick clear` removes them all.

To refresh later, run `just rack refresh` again. It is faster after the first run. To change your answers, run `just rack setup --replace`. It keeps your chart, body measurements, fit allowances, block list, and existing picks by default.

To never see a designer, a country of origin or a color again, block it. In Rack, use the Block button on a row in Brands, or the Block view. In a terminal:

```sh
just rack block add designer "<designer name>"
just rack block add origin <country>
just rack block add color <color>
```

For you and Brands drop them at once, and the scan stops reading blocked designers. A piece is blocked when any of its colors is blocked. `just rack block` shows the list, and `just rack block remove designer|origin|color <name>` takes a name off it. An unblocked designer is back in Brands at once, and in For you after the next `just rack refresh`. A piece with no origin listed stays in. `just rack setup --replace` keeps the list. The Block view and buttons need `just dev`: a static copy of Rack shows no block controls.

## Set up with an AI agent

Claude Code, Codex or any coding agent can do the setup for you. Open the agent in the `rack` folder and paste:

> Set up Rack for me. Follow "Set up Rack for someone" in AGENTS.md.

The agent asks you seven questions in one message and starts the SSENSE window. You sign in to SSENSE yourself. Then the agent runs `just rack setup` and `just rack refresh`. Rack itself uses no AI. The agent only spends tokens on reading the short summaries the commands print. In our test, a Sonnet agent did the whole setup in 9 commands and about 55,000 tokens, most of it while the 10-minute refresh ran.

## Your profile

`just rack setup` writes `profile.json` for you. You only need this table to fine-tune it by hand.

| Field     | What it holds                                                                                                                                                                                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gender`  | `"women"` to read SSENSE's women's department, or `"men"`. Listings, product pages, designers and recommendations all come from this department.                                                                                                                                                                                                                          |
| `vault`   | The folder for your wardrobe notes, for example `"~/rack-wardrobe"`. Rack makes it.                                                                                                                                                                                                                                                                                       |
| `seasons` | The seasons to scan, as the first three digits of SSENSE product codes: `"262"` is FW26 and `"271"` is SS27.                                                                                                                                                                                                                                                              |
| `sizes`   | The size labels you wear, per kind, written exactly as SSENSE shows them. Each entry is a pattern: `"^S$"` matches S, `"^FR 36$"` matches FR 36, and `"^(WAIST )?(US )?27$"` matches WAIST US 27. A list means "first one in stock wins". The kinds are `bottom`, `shoe`, `outer`, `knit`, `shirt` and `tee`. Dresses, jumpsuits, and bodysuits also have separate kinds. |
| `garment` | Measurements in cm of your best-fitting pants (`bottom`) and tee (`tee`), laid flat. See "Measure your best fit" below.                                                                                                                                                                                                                                                   |
| `body`    | Your body measurements in cm. Rack uses them only for a kind with no `garment` entry.                                                                                                                                                                                                                                                                                     |
| `brands`  | SSENSE designer slugs to always scan (`include`). The slug is the last part of the designer URL, for example `the-row` in `ssense.com/en-us/women/designers/the-row`.                                                                                                                                                                                                     |
| `block`   | What Rack never recommends: designer slugs (`designers`), countries of origin (`origins`, spelled as on SSENSE product pages) and color names (`colors`). Optional. Change it with `just rack block`.                                                                                                                                                                     |
| `chart`   | Your birth-chart placements as sign names, for example `{ "venus": "<sign>" }`. Optional. Change it with `just rack chart` or the Chart view.                                                                                                                                                                                                                             |
| `skip`    | Words in product names to ignore, such as bags and jewelry.                                                                                                                                                                                                                                                                                                               |
| `weights` | How brand scores mix your wardrobe (`attribute`), SSENSE's own recommendations (`corec`) and the designers' story (`story`). Leave the default.                                                                                                                                                                                                                           |

### Measure your best fit

`just rack setup` reads these from SSENSE when you paste a link. If the piece is not on SSENSE, lay it flat and measure it in cm:

| Measure     | How                                                                |
| ----------- | ------------------------------------------------------------------ |
| Waist       | Straight across the top of the waistband.                          |
| Rise        | From the crotch seam up to the top of the waistband, at the front. |
| Inseam      | From the crotch seam down the inside of the leg to the hem.        |
| Leg opening | Straight across the hem.                                           |
| Chest       | Straight across, from armpit to armpit.                            |
| Shoulder    | From one shoulder seam to the other.                               |
| Length      | From the top of the shoulder, next to the collar, down to the hem. |

`tolerance` is how many cm away from your measurements still counts as a fit. The default is 2.

## If something fails

| Message                                             | What to do                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------------- |
| `No Chromium on port 9223`                          | The SSENSE window is closed. Start it again with the command in step 2.           |
| `No profile at ...`                                 | Run `just rack setup` (step 3).                                                   |
| `The catalog is empty`                              | Your SSENSE account has no orders yet, or step 4 did not finish.                  |
| `is not an SSENSE product link`                     | Copy the link from the product page itself, not from a list of products.          |
| A command reads no orders or no wishlist            | Your SSENSE sign-in in that window expired. Sign in again there.                  |
| `The SSENSE tab closed or navigated during the run` | Do not use the `#rack` tab that Rack opens in that window. Run the command again. |

## Your data stays on your computer

`profile.json`, the CLI's `packages/recommender/data/` folder and Rack's `apps/rack/public/data/` hold your personal data. Git ignores those paths, the picks list, generated picks, the Shelf reading list, and covers. New checkouts open with empty lists. The SSENSE browser keeps your sign-in in its own profile folder.

## Commands

| Command                                                        | What it does                                                                                                            |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `just rack help`                                               | Lists every command.                                                                                                    |
| `just rack setup`                                              | Asks a few questions and writes your profile and fit references. Every answer can also be a flag; see `just rack help`. |
| `just rack refresh`                                            | Runs every step after setup, in order: orders, wardrobe notes, wishlist, brands, scan and rank.                         |
| `just rack pick add <link> [size]`                             | Adds an SSENSE piece to your picks, in your best size. `pick remove <link>` and `pick clear` take them out.             |
| `just rack block add\|remove <designer\|origin\|color> <name>` | Blocks a designer, a country of origin or a color, or unblocks it. `just rack block` shows the list.                    |
| `just rack chart set <placement> <sign> ...`                   | Sets your birth-chart placements. `chart clear` removes them, and `chart` shows the themes.                             |
| `just rack orders`                                             | Reads your SSENSE orders and which ones you returned.                                                                   |
| `just rack catalog import <orders\|md\|all\|file>`             | Shows what it would add to the catalog; `--write` writes the notes.                                                     |
| `just rack catalog build`                                      | Copies the catalog (and local photos) to Rack.                                                                          |
| `just rack catalog export --json\|--csv`                       | Prints the catalog. Rack can import the file.                                                                           |
| `just rack wishlist`                                           | Reads your wishlist and prints the kinds, colors, brands and sizes you save.                                            |
| `just rack brands`                                             | Scores every SSENSE designer against your wardrobe, with reasons, and flags new designers.                              |
| `just rack scan [brand ...]`                                   | Lists this season's pieces from your brands and the top scored brands, with per-size measurements.                      |
| `just rack rank [kind] [brand]`                                | Prints the best size of each piece for you, and what to check. Writes the top 12 per kind to Rack's For you view.       |
| `just pull`                                                    | Refreshes Rack's picks.                                                                                                 |
| `just dev`                                                     | Runs Rack at http://localhost:5178.                                                                                     |

In Rack, click a piece to open it. Use the left and right arrow keys to go to the previous or next piece. Press Esc to close.

The URL keeps the view: `?view=picks&type=bottoms&sort=price&piece=<SKU>` opens that piece, and `?view=brands&show=owned` lists the brands you own.

Add pieces you did not buy on SSENSE as notes in your `vault`, with the same fields as the other notes. To stop the import from recreating a note you deleted, add the note's name to `.rackignore` in that folder.

To find labels SSENSE does not carry, ask an agent to use the `rack-discover` skill in `.claude/skills`. It writes leads with sources to `packages/recommender/data/leads.md` for you to review.

### How fit works

Waist and rise choose the size of a bottom. Chest and shoulder choose the size of a top. Inseam, hem, length and sleeve are the cut: Rack reports them but never uses them to choose. A top without its own reference uses your tee plus room: shirts 2 cm, knits 3 cm, outerwear 5 cm, flat. A piece with an elastic or drawstring waist uses your size labels, because a relaxed elastic waist measures small. Dresses, jumpsuits, and bodysuits use your top size labels unless you set sizes for that kind.

### How the brand score works

Each piece becomes features: kind, garment, color, fabric, cut words, price tier and origin. Your wardrobe, plus your wishlist at half weight, becomes a share of each feature. So does each brand, from its SSENSE listings. Features that almost every brand has count less. The score is how close the two are (cosine similarity). The reasons are the features where a brand is above the average brand and you have them too. The score blends this with SSENSE's own "You may also like" for every piece you own that has an SSENSE product link: how often SSENSE recommends a brand next to your pieces, not counting each piece's own brand. `weights` in `profile.json` set the mix. The recommendations come from the same API the product page calls, and it answers for older pieces whose pages no longer load.

### Birth chart

Give Rack the signs of your placements, in the Chart view (under `just dev`) or in a terminal:

```sh
just rack chart set venus <sign> rising <sign> sun <sign>
just rack chart clear
```

Rack stores the sign names in `profile.json` and never a birth date, time or place. Each sign gives a style theme in Rack's own words: colors, fabrics, cuts and designer themes. Venus counts most (35 %), then Rising (25 %), Sun (20 %), Mars and Moon (10 % each). With a chart, how well a piece fits it is 15 % of its rank in For you, and a card that fits a theme strongly names it, for example `VENUS · LEATHER, BLACK`. Without a chart, the rank is as before.

Rack also keeps what SSENSE writes about each designer in `packages/recommender/data/designers.json`: the full text, and rules pull out the people named as founder or designer, the founding year, the base city and country, themes from a fixed list (workwear, tailoring, avant-garde and others) and keywords that set the designer apart. No view shows the text. It feeds the story part of the score: how close a designer's themes and keywords are to those of the designers you own, always scan and save. With `story` in `weights` (0.55 attributes, 0.25 SSENSE, 0.2 story by default), the reasons also name the shared themes.

The season flag (FW26, SS27) comes from the first three SKU digits. That rule is an inference, not an SSENSE label.

## Run Shelf

1. Run `just shelf-lookup "path/to/reading note.md"`. Set `SHELF_NOTE` to use the same note with `just shelf-lookup`. Shelf reads the Posts and All Books tables. It saves covers in `apps/shelf/public/covers/`. For `reading.md`, put your covers in `reading/covers/` beside the note. Name each cover after the book, for example `get-together.jpg` for _Get Together_. Shelf checks your cover first, then the post image, Open Library, Amazon, and the post's quote card. It finds the vault from the nearest `.obsidian` folder. Without that folder, it uses the note folder. Set `SHELF_VAULT` to use a different folder for embedded images. The first lookup took about three minutes in testing.
2. Run `just shelf`.
3. Open http://localhost:5180.

Shelf links to store searches. It does not check stock or prices. A book matches Open Library only when the title and the author agree, so a book with no author on its cover has no match. Shelf has the UI SDK agent bridge (`apps/shelf/src/agent.ts`): a browser agent can read the list and set the filter through WebMCP.

## How Rack is built

Behavior, markup and style are three separate layers. To restyle an app, you swap one CSS import.

| Layer    | Where                                                         | What it does                                                                                                         |
| -------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Behavior | [UI SDK](https://github.com/vercel-labs/ui) (`@ui-sdk/react`) | Headless parts: Dialog, SegmentedControl, Field, Carousel. Keyboard, focus and ARIA.                                 |
| Markup   | the apps                                                      | Plain semantic HTML and UI SDK parts, written to the contract in `docs/markup.md`. No classes, inline styles or CSS. |
| Style    | `packages/style-*`                                            | Pure CSS packages. They style HTML elements, ARIA roles and UI SDK `data-slot` states only.                          |

| Path                           | What it is                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/rack`                    | Rack: picks with photos, price, fabric, origin, measurements and fit; your wardrobe catalog; brand scores.                                      |
| `packages/recommender`         | The `rack` CLI: profile, wardrobe catalog, fit engine, brand scorer, SSENSE readers.                                                            |
| `apps/shelf`                   | Shelf: the reading list from the Obsidian vault, with store links (Amazon, Bookshop, AbeBooks) and free or borrowable copies from Open Library. |
| `apps/kit`                     | Kit: every pattern in the markup contract, with sample data. Use it to build or check a style without Rack.                                     |
| `packages/style-micrographics` | The default look: white on black, Departure Mono, 8 px cells, 1 px rules. From the Are.na board "2030 — Micrographics and New Wave".            |

## Change the look

Rack imports one style package at the top of `apps/rack/src/main.tsx`. To restyle Rack, import another one there. A second style, Post (stamps and a library card from the FW26 board), proved the swap and was then removed. It is in commit `7736206`. To make a new style, follow "Write a new style" in `docs/markup.md`.

Every style package follows these rules:

1. It styles only the contract in `docs/markup.md`: elements, ARIA roles, UI SDK `data-slot` and state attributes, and `#content`. No class selectors. `just contract` checks this against the slots in `@ui-sdk/core/web.css`.
2. It brings its own fonts with their licenses. Micrographics uses Departure Mono (SIL OFL 1.1).
3. Its colors come from a reference the user picked, not from a stock palette. It states the contrast of its text colors in `tokens.css`. Text is 4.5:1 or more.
4. It follows Vercel's Web Interface Guidelines (`docs/web-interface-guidelines.md`, MIT, vendored): visible focus, 44 px targets on touch screens, tabular numbers, and no motion when reduced motion is on.

## Check

Run `just fmt` to format every file with `bun fmt`. Then run `just check`. It checks types, lint rules, formatting, effects, and the markup contract for all three apps. It also runs the tests and builds all three apps. TypeScript is strict, with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noImplicitOverride` and `noFallthroughCasesInSwitch`. Then look at the app in a browser at desktop and phone widths.
