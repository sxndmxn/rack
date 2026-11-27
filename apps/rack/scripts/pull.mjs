// Reads every product in picks.json from SSENSE and writes src/data/items.json.
// Usage: bun run pull (needs the signed-in Chromium, see README).

import { readFileSync, writeFileSync } from "node:fs"
import { evaluate } from "./cdp.mjs"

const root = new URL("..", import.meta.url)
const picks = JSON.parse(readFileSync(new URL("picks.json", root), "utf8"))
const out = new URL("src/data/items.json", root)

// Runs inside the SSENSE tab. Product facts come from the server HTML. The sale
// price only appears after the page renders, so each page also loads in a hidden frame.
async function readProducts(paths) {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const grab = (text, key) => {
    const start = text.indexOf(key)
    if (start < 0) return null
    const from = start + key.length
    const open = text[from]
    const close = open === "[" ? "]" : "}"
    let depth = 0
    let inString = false
    for (let k = from; k < text.length; k++) {
      const c = text[k]
      if (inString) {
        if (c === "\\") k++
        else if (c === '"') inString = false
        continue
      }
      if (c === '"') inString = true
      else if (c === open) depth++
      else if (c === close && --depth === 0) return JSON.parse(text.slice(from, k + 1))
    }
    return null
  }
  const str = (text, re) => {
    const m = text.match(re)
    if (!m) return null
    return m[1]
      .replace(/\\+r\\+n|\\+n/g, "\n")
      .replace(/\\+u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&")
  }

  async function facts(path) {
    const res = await fetch(`/en-us/men/product/${path}`, { credentials: "include" })
    if (!res.ok) return { path, error: `HTTP ${res.status}` }
    const h = (await res.text()).replace(/\\"/g, '"')
    const sku = str(h, /"productCode":"([^"]+)"/)
    if (!sku) return { path, error: "no product data" }
    const slug = str(h, new RegExp(`${sku}_\\d+/([^"/]+)\\.jpg`))
    const shots = [...new Set([...h.matchAll(new RegExp(`${sku}_(\\d+)/`, "g"))].map((m) => Number(m[1])))]
    const description = str(h, /"descriptionByLanguage":\{"en":"((?:[^"\\]|\\.)*)"/) ?? ""
    const lines = description.split("\n").map((l) => l.trim()).filter(Boolean)
    const variants = grab(h, '"variants":') ?? []
    return {
      path,
      sku,
      brand: str(h, /"newBrand":\{"name":\{"en":"([^"]+)"/),
      name: str(h, /"fields":\{"productName":"((?:[^"\\]|\\.)*)"/),
      category: str(h, /"newCategory":\{[^}]*?"seoKeyword":\{"en":"([^"]+)"/),
      origin: str(h, /"countryOrigin":\{"nameByLanguage":\{"en":"([^"]+)"/),
      composition: str(h, /"compositionByLanguage":\{"en":"((?:[^"\\]|\\.)*)"/),
      summary: lines.find((l) => !l.startsWith("·") && !l.startsWith("Supplier color")) ?? null,
      features: lines.filter((l) => l.startsWith("·")).map((l) => l.slice(1).trim()),
      color: lines.find((l) => l.startsWith("Supplier color"))?.replace(/^Supplier color:\s*/, "") ?? null,
      model: str(h, /(Model is [^<"]+? and wears size [^<".]+)/),
      // Sometimes already the sale price: the rendered page is the source of truth.
      regular: Number(str(h, /"fields":\{[^}]*?"price":(\d+)/)),
      images: slug ? shots.sort((a, b) => a - b).map((n) => `https://img.ssensemedia.com/images/f_auto,c_limit,w_{w}/${sku}_${n}/${slug}.jpg`) : [],
      sizes: variants.map((v) => ({
        size: v.size?.name ?? "",
        conversion: v.size?.conversion ?? "",
        stock: v.stock ?? 0,
        m: Object.fromEntries((v.measurements ?? []).map((q) => [q.metricName.replace(/\s+/g, "_"), q.cm])),
      })),
    }
  }

  async function shownPrice(path) {
    const frame = document.createElement("iframe")
    frame.style.cssText = "width:1200px;height:900px;position:fixed;left:-5000px;top:0"
    frame.src = `/en-us/men/product/${path}`
    document.body.appendChild(frame)
    await new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }))
    await sleep(4500)
    const doc = frame.contentDocument
    const amount = (el) => (el ? Number(el.textContent.replace(/[^\d]/g, "")) : null)
    const now = amount(doc?.querySelector(".product-price__price:not(.product-price__sale)"))
    const regular = amount(doc?.querySelector(".product-price__sale-line"))
    frame.remove()
    return now === null ? null : { now, regular: regular ?? now }
  }

  const queue = [...paths]
  const byPath = {}
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (queue.length) {
        const path = queue.shift()
        byPath[path] = await facts(path)
      }
    }),
  )
  for (const path of paths) {
    if (!byPath[path].error) byPath[path].shown = await shownPrice(path)
    await sleep(300)
  }
  return JSON.stringify(byPath)
}

const paths = [...new Set([...picks.items.map((i) => i.path), ...Object.values(picks.refs).map((r) => r.path)])]
console.error(`Reading ${paths.length} products. This takes about ${Math.ceil(paths.length * 5.2 / 60)} min.`)
const byPath = JSON.parse(await evaluate(`(${readProducts.toString()})(${JSON.stringify(paths)})`))

const failed = Object.values(byPath).filter((p) => p.error)
for (const p of Object.values(byPath)) {
  if (!p.error && !p.shown) console.error(`NO SHOWN PRICE ${p.path}: using the server price`)
}
for (const p of failed) console.error(`FAILED ${p.path}: ${p.error}`)

const season = (sku) => {
  const yy = sku.slice(0, 2)
  const half = sku[2]
  return half === "1" ? `SS${yy}` : half === "2" ? `FW${yy}` : null
}

const product = (p) => ({
  ...p,
  url: `https://www.ssense.com/en-us/men/product/${p.path}`,
  season: season(p.sku),
  price: p.shown ?? { now: p.regular, regular: p.regular, unchecked: true },
  shown: undefined,
  regular: undefined,
})

const refs = Object.fromEntries(
  Object.entries(picks.refs).map(([key, ref]) => {
    const p = byPath[ref.path]
    const size = p.error ? null : p.sizes.find((s) => s.size === ref.size)
    return [key, { ...ref, m: size?.m ?? {} }]
  }),
)

const items = picks.items
  .filter((pick) => !byPath[pick.path].error)
  .map((pick) => ({ ...product(byPath[pick.path]), ...pick }))

const unmatched = items.filter((item) => !item.sizes.some((row) => row.size === item.size))
for (const item of unmatched) {
  console.error(`NO SIZE "${item.size}" for ${item.path}. Listed: ${item.sizes.map((row) => row.size).join(", ")}`)
}

writeFileSync(out, `${JSON.stringify({ checkedAt: new Date().toISOString(), refs, items }, null, 2)}\n`)
console.error(`Wrote ${items.length} items to src/data/items.json.`)
if (failed.length || unmatched.length) process.exitCode = 1
