# micro

A monorepo of React components in one strict style, micrographics, and the apps built from them.

| Path | What it is |
| --- | --- |
| `packages/ui` | `@micro/ui`: the components and `micro.css`. Built on the headless behaviors of [UI SDK](https://github.com/vercel-labs/ui) (`@ui-sdk/react`). |
| `apps/rack` | Rack: the pieces picked for my wardrobe, with photos, price, type, origin, fabric, measurements and a link to SSENSE. |

## Run the rack

1. Run `just install`.
2. Run `just dev`.
3. Open http://localhost:5178.

Click a piece to open it. Use the left and right arrow keys to go to the previous or next piece. Press Esc to close.

## Add or change a piece

1. Edit `apps/rack/picks.json`. Each piece has the SSENSE product path, a section, your size, and a note or a fit warning.
2. Start Chromium with `--remote-debugging-port=9223 --user-data-dir=$HOME/.cache/chromium-ssense` and open ssense.com in it.
3. Run `just pull`. It reads each product page and writes `apps/rack/src/data/items.json`. It takes about 6 s for each piece.

The pull only reads pages. It never clicks, because the bag in that browser is live.

`refs` in `picks.json` are the pieces you own, as current SSENSE listings of the same model. The rack compares each pick with them. Shoes have no measurements on SSENSE.

Jackets are compared with your tee, so their chest and length differences show how much room they leave over it. The season flag (FW26, SS27) is read from the first three SKU digits. That rule is an inference, not an SSENSE label.

## The micrographics rules

Every component in `packages/ui` follows these rules. Change the rule here first if a component needs to break one.

1. One typeface: Departure Mono by Helena Zhang (SIL OFL 1.1). Text is 14 px. The page title is 44 px, a multiple of its 11 px pixel grid.
2. Two colors: black ink on white paper, plus `#595959` for secondary text. Emphasis is inversion (white on black), not a new color. Product photos bring their own color.
3. An 8 px cell. Every size, gap and padding is a multiple of 8 px. Lines are 24 px.
4. 1 px black rules and borders. No radius, no shadow, no gradient.
5. Motion moves in steps (`steps(3)`, 120 ms) and stops when reduced motion is on.
6. Numbers line up in tables, and counters have two digits (`01/28`).
7. Vercel's Web Interface Guidelines apply too: `docs/web-interface-guidelines.md` (MIT, vendored). `AGENTS.md` points agents at all three rule sets.
8. Behavior comes from UI SDK. Do not hand-write `role=` markup for something it ships. Style its parts through `data-slot` and state attributes.

## Check

Run `just check`. It runs the typecheck and fails on any `useEffect`. TypeScript is strict, with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noImplicitOverride` and `noFallthroughCasesInSwitch`. Then look at the app in a browser at desktop and phone widths.

The URL keeps the view: `?type=bottoms&sort=price&piece=<SKU>` opens that piece.
