# Install packages
install:
    bun install

# The recommender CLI: just rack help. Positional arguments keep quoted values, such as --pants-size "WAIST US 27", whole.
[positional-arguments]
rack *args:
    @node packages/recommender/src/bin/rack.ts "$@"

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

# Run Shelf, the reading list, at http://localhost:5180
shelf:
    cd apps/shelf && bun run dev

# Look up each book of the vault reading list on Open Library, then write Shelf's data
[positional-arguments]
shelf-lookup *args:
    node apps/shelf/scripts/lookup.ts "$@"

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
    bunx oxlint --deny-warnings

# Fail on effects: derive values during render, and put side effects in event handlers or component callbacks
no-effects:
    ! rg --no-require-git -n 'use(Layout|Insertion)?Effect\b' apps packages --glob '!**/node_modules/**'

# Style packages: no class selectors, and only slots UI SDK renders
contract:
    node scripts/contract.mjs

# Rack carries no styling: no classes, inline styles, invented data attributes or CSS files
rack-clean:
    ! rg --no-require-git -n '\s(className|style|data-[a-z-]+)=["{]' apps/rack/src
    ! fd -e css . apps/rack/src | rg .

# Shelf carries no styling either
shelf-clean:
    ! rg --no-require-git -n '\s(className|style|data-[a-z-]+)=["{]' apps/shelf/src
    ! fd -e css . apps/shelf/src | rg .

kit-clean:
    ! rg --no-require-git -n '\s(className|style|data-[a-z-]+)=["{]' apps/kit/src
    ! fd -e css . apps/kit/src | rg .

test:
    bun test tests

build:
    bun run build

# Everything an agent or a person runs before a commit
check: typecheck lint fmt-check no-effects contract rack-clean shelf-clean kit-clean test build
