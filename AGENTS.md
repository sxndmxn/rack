# Agent rules for Rack

## Set up Rack for someone

Use this section when a person asks you to set up Rack. You run the commands. The person signs in to SSENSE and answers questions. Keep your token use low: every command below prints a short summary.

Rules:

1. Never open data files: anything in `packages/recommender/data/`, `apps/rack/public/data/`, `apps/rack/src/data/`, or the person's wardrobe folder. They are large and personal.
2. Do not read source code to set up Rack. This section and `README.md` hold everything you need.
3. End every command with `2>&1 | tail -n 20`.
4. Run each command once. If a command fails, its last lines name the fix. Fix that one thing, then run the command once more.
5. Never click, type or navigate in the SSENSE browser window. The person's bag there is live. Rack only reads pages, in its own tab.

Steps:

1. Check the tools: `git --version; node --version; bun --version; just --version`. Node must be 24 or newer. If a tool is missing, show the person the install command from the table "What you need" in `README.md`, and wait while they run it.
2. Run `just install`.
3. Start the SSENSE browser in the background with the command for the person's system from step 2 of "Set up Rack" in `README.md`. Ask the person to sign in to SSENSE in the window that opens, and wait for them to say they are signed in.
4. Ask these questions in one message:
   1. Do you shop SSENSE women's or men's?
   2. Which folder should hold your wardrobe notes? The default is `~/rack-wardrobe`.
   3. Your best-fitting pants or jeans: the SSENSE link and the size you own. If they are not on SSENSE, give their measurements laid flat in cm: waist, rise, inseam and leg opening.
   4. Your best-fitting T-shirt or top: the SSENSE link and the size you own. If it is not on SSENSE, give its measurements laid flat in cm: chest, shoulder and length.
   5. The sizes you wear, written as SSENSE shows them: pants (for example WAIST US 27), tops (for example S, FR 36) and shoes (for example IT 38).
   6. Designers you love. This is optional.
   7. Designers, countries of origin or colors you never want to see. This is optional.
5. Run setup once, with the answers as flags. Example:

   ```sh
   just rack setup --gender women --vault "~/rack-wardrobe" --pants "<link>" --pants-size "WAIST US 27" --top "<link>" --top-size "S" --pants-sizes "WAIST US 27" --top-sizes "S, FR 36" --shoes "IT 38" --designers "The Row, Khaite" 2>&1 | tail -n 20
   ```

   For a piece that is not on SSENSE, use `--pants-cm "waist=38, rise=27, inseam=80, leg_opening=24"` or `--top-cm "chest=50, shoulder=42, length=64"` instead of the link and size. `just rack help` lists every flag. If `profile.json` already exists, add `--replace`.

   If they answered question 7, block those names before the refresh, so the scan skips them: `just rack block add designer "<name>" ...`, `just rack block add origin <country> ...` and `just rack block add color <color> ...`.

6. Run `just rack refresh 2>&1 | tail -n 20`. The first run reads every SSENSE designer and took about 10 minutes in testing. Give the command a 30-minute timeout, or run it in the background and wait for it to finish. Do not check on it while it runs. When it finishes, its last line says how many pieces, brands and ranked pieces Rack has.
7. Tell the person to run `just dev` and open http://localhost:5178. To add a piece to their picks later, they run `just rack pick add <SSENSE link>`, then `just pull`. To block a designer, a country or a color later, they use the Block view in Rack, or run `just rack block add designer|origin|color <name>`. For birth-chart mode, they choose signs in Rack's Chart view, or run `just rack chart set venus <sign> ...`.

## Change Rack

Read these before you change any UI in this repo.

1. `docs/markup.md`, the markup contract. Apps write semantic HTML and UI SDK parts only: no `className`, no `style`, no invented `data-*` attributes and no CSS files. All styling lives in `packages/style-*`, which target the contract only. Read "Change the look" in `README.md`.
2. `docs/web-interface-guidelines.md`: Vercel's Web Interface Guidelines. Follow every MUST and NEVER.
3. UI SDK: read `apps/rack/node_modules/@ui-sdk/react/docs/llms.txt`, then only the component pages you use. Import each component from its own entry. Never hand-write `role=` markup for a component UI SDK ships.

No `useEffect`, `useLayoutEffect` or `useInsertionEffect`. Derive values during render. Put side effects in event handlers or in component callbacks such as `onOpenChange`. Run one-time setup at module level. `just no-effects` fails when an effect appears. This follows Vercel's React rules `rerender-derived-state-no-effect` and `rerender-move-effect-to-event`.

The recommender CLI (`packages/recommender`) reads SSENSE through a signed-in Chromium on port 9223. It must only read: never click, because the bag there is live. Personal data (`profile.json`, `packages/recommender/data/`, `apps/rack/public/data/`) stays out of Git.

TypeScript runs in strict mode with extra checks (`tsconfig.base.json`). Do not weaken them, and never suppress an error. Fix the code.

Format with `just fmt`. It runs `bun fmt` with the settings in `bunfig.toml`.

Put the exports at the bottom of each file, in one `export { ... }` statement. Mark types with `type`, for example `export { loadProfile, type Profile }`. Re-exports (`export { ... } from`) go there too.

No code calls `console`. The CLI writes through `print` (stdout) and `printError` (stderr) in `packages/recommender/src/out.ts`. Scripts use `process.stdout.write`. `just lint` runs oxlint (`.oxlintrc.json`) and fails on a `console` call or an export above other code.

Check every change with `just check`, then look at the app in a browser at desktop and phone widths.
