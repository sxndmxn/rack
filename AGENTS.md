# Agent rules for micro

Read these before you change any UI in this repo.

1. `docs/markup.md`, the markup contract. Apps write semantic HTML and UI SDK parts only: no `className`, no `style`, no invented `data-*` attributes and no CSS files. All styling lives in `packages/style-*`, which target the contract only. Read "Change the look" in `README.md`.
2. `docs/web-interface-guidelines.md`: Vercel's Web Interface Guidelines. Follow every MUST and NEVER.
3. UI SDK: read `node_modules/@ui-sdk/react/docs/llms.txt`, then only the component pages you use. Import each component from its own entry. Never hand-write `role=` markup for a component UI SDK ships.

No `useEffect`, `useLayoutEffect` or `useInsertionEffect`. Derive values during render. Put side effects in event handlers or in component callbacks such as `onOpenChange`. Run one-time setup at module level. `just no-effects` fails when an effect appears. This follows Vercel's React rules `rerender-derived-state-no-effect` and `rerender-move-effect-to-event`.

The recommender CLI (`packages/recommender`) reads SSENSE through a signed-in Chromium on port 9223. It must only read: never click, because the bag there is live. Personal data (`profile.json`, `packages/recommender/data/`, `apps/rack/public/data/`) stays out of Git.

TypeScript runs in strict mode with extra checks (`tsconfig.base.json`). Do not weaken them, and never suppress an error. Fix the code.

Check every change with `just check`, then look at the app in a browser at desktop and phone widths.
