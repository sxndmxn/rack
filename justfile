# Install packages
install:
    bun install

# Read every piece in apps/rack/picks.json from SSENSE (needs the signed-in Chromium on port 9223)
pull:
    cd apps/rack && node scripts/pull.mjs

# Run the rack at http://localhost:5178
dev:
    cd apps/rack && bun run dev

# Build and serve the production bundle at http://localhost:5178
serve:
    cd apps/rack && bun run build && bun run preview

# Show every markup pattern at http://localhost:5179 (?style=<name> picks the stylesheet)
kit:
    cd apps/kit && bun run dev

typecheck:
    bun run typecheck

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
check: typecheck no-effects contract rack-clean
