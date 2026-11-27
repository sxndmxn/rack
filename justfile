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

typecheck:
    bun run typecheck

# Fail on effects: derive values during render, and put side effects in event handlers or component callbacks
no-effects:
    ! rg -n 'use(Layout|Insertion)?Effect\b' apps packages --glob '!**/node_modules/**'

# Everything an agent or a person runs before a commit
check: typecheck no-effects
