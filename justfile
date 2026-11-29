# Install packages
install:
    bun install

# The recommender CLI: just rack help. Positional arguments keep quoted values, such as --pants-size "WAIST US 27", whole.
[positional-arguments]
rack *args:
    @node packages/recommender/src/bin/rack.ts "$@"

# The full refresh: wishlist, brand scores, this season's pieces, then your best sizes
recommend:
    node packages/recommender/src/bin/rack.ts wishlist
    node packages/recommender/src/bin/rack.ts brands
    node packages/recommender/src/bin/rack.ts scan
    node packages/recommender/src/bin/rack.ts rank

# Refresh Rack's picks from SSENSE (needs the signed-in Chromium on port 9223)
pull:
    node packages/recommender/src/bin/rack.ts pull

# Run the rack at http://localhost:5178
dev:
    cd apps/rack && bun run dev

# Build and serve the production bundle at http://localhost:5178
serve:
    cd apps/rack && bun run build && bun run preview

# Show every markup pattern at http://localhost:5179
kit:
    cd apps/kit && bun run dev

typecheck:
    bun run typecheck

# Format every file with bun fmt (settings in bunfig.toml)
fmt:
    bun fmt

# Fail when a file is not formatted
fmt-check:
    bun fmt --check

# oxlint (.oxlintrc.json): no console calls, and every export at the bottom of its file
lint:
    bunx oxlint

# Fail on effects: derive values during render, and put side effects in event handlers or component callbacks
no-effects:
    ! rg -n 'use(Layout|Insertion)?Effect\b' apps packages --glob '!**/node_modules/**'

# Style packages: no class selectors, and only slots UI SDK renders
contract:
    node scripts/contract.mjs

# Rack carries no styling: no classes, inline styles, invented data attributes or CSS files
rack-clean:
    ! rg -n '\s(className|style|data-[a-z-]+)=["{]' apps/rack/src
    ! fd -e css . apps/rack/src | rg .

# Everything an agent or a person runs before a commit
check: typecheck lint fmt-check no-effects contract rack-clean
