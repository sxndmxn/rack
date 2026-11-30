// Checks every style package against the markup contract (docs/markup.md):
// no class selectors, and every [data-slot] value must be a slot UI SDK renders.
// Usage: node scripts/contract.mjs

import { readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))
const require = createRequire(join(root, "apps/rack/package.json"))
const webCss = readFileSync(require.resolve("@ui-sdk/core/web.css"), "utf8")
const known = new Set([...webCss.matchAll(/data-slot="([a-z-]+)"/g)].map((m) => m[1]))

const cssFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() && entry.name !== "node_modules"
      ? cssFiles(join(dir, entry.name))
      : entry.name.endsWith(".css")
        ? [join(dir, entry.name)]
        : [],
  )

// Selector preludes: the text before each "{" that is not an at-rule.
const preludes = (css) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/"[^"]*"/g, (s) => s.replace(/[{}]/g, ""))
    .split("{")
    .slice(0, -1)
    .map((chunk) => chunk.slice(Math.max(chunk.lastIndexOf("}"), chunk.lastIndexOf(";")) + 1).trim())
    .filter((prelude) => prelude && !prelude.startsWith("@") && !/^(from|to|\d+%)$/.test(prelude))

let failures = 0
const packages = readdirSync(join(root, "packages")).filter((name) => name.startsWith("style-"))
for (const pkg of packages) {
  const styled = new Set()
  for (const file of cssFiles(join(root, "packages", pkg))) {
    for (const prelude of preludes(readFileSync(file, "utf8"))) {
      const withoutStrings = prelude.replace(/"[^"]*"|'[^']*'/g, '""')
      if (/(^|[\s,>+~(])\.[a-zA-Z_-]/.test(withoutStrings)) {
        process.stderr.write(`${pkg}: class selector in ${file.replace(root, "")}: ${prelude}\n`)
        failures++
      }
      for (const [, slot] of prelude.matchAll(/data-slot="([a-z-]+)"/g)) {
        if (!known.has(slot)) {
          process.stderr.write(`${pkg}: unknown slot "${slot}" in ${file.replace(root, "")}\n`)
          failures++
        }
        styled.add(slot)
      }
    }
  }
  process.stdout.write(`${pkg}: ${styled.size} UI SDK slots styled\n`)
}
if (!packages.length) {
  process.stderr.write("No style packages found in packages/style-*\n")
  failures++
}
process.exitCode = failures ? 1 : 0
