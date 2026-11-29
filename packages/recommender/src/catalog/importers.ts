// Turns each source into pieces: SSENSE orders, the Obsidian wardrobe.md note, the old wardrobe app, and Rack exports.

import { existsSync, readFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { colorFamily, kind as kindOf, type Kind } from "../classify.ts"
import type { Order } from "../ssense.ts"
import { piecesFromText } from "./exchange.ts"
import { piece, type Piece } from "./piece.ts"

// SSENSE orders, as written by `rack orders` (data/orders.json). Returned SKUs become status "returned".
function fromOrders(file: string): Piece[] {
  const { orders, returned } = JSON.parse(readFileSync(file, "utf8")) as { orders: Order[]; returned: string[] }
  const back = new Set(returned)
  return orders.flatMap((order) =>
    order.items
      .filter((item) => !HOME.test(item.name))
      .map((item) => {
        const COLOR =
          "Black|White|Off-White|Brown|Gray|Grey|Navy|Blue|Indigo|Green|Khaki|Taupe|Beige|Tan|Burgundy|Red|Cream|Gold|Silver"
        const color = item.name.match(new RegExp(`^((?:${COLOR})(?: & (?:${COLOR}))?)\\b`))?.[1]
        return piece({
          brand: item.brand,
          name: color ? item.name.slice(color.length).trim() : item.name,
          ...(color ? { color } : {}),
          size: item.size,
          sku: item.sku,
          ...(item.url ? { url: `https://www.ssense.com${item.url}` } : {}),
          // SSENSE's image server keys photos by product code (the SKU without its two size digits); the file name is ignored.
          photo: `https://img.ssensemedia.com/images/f_auto,c_limit,w_480/${item.sku.slice(0, -2)}_1/photo.jpg`,
          ...(item.price !== null ? { price: item.price } : {}),
          ...(item.regular !== null ? { regular: item.regular } : {}),
          ...(order.date ? { acquired: new Date(`${order.date} 12:00`).toISOString().slice(0, 10) } : {}),
          sources: ["ssense-order"],
          status: back.has(item.sku) ? "returned" : "owned",
        })
      }),
  )
}

// Older order files kept each order's items as one text block. Converts them to the current shape.
function ordersFromText(text: { orders: { id: string; date: string; items: string }[] }): {
  orders: Order[]
  returned: string[]
} {
  const money = (s: string | undefined) =>
    s && /^\$[\d,.]+$/.test(s.trim()) ? Number(s.trim().replace(/[$,]/g, "")) : null
  return {
    orders: text.orders.map((o) => {
      const lines = o.items
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
      const items = lines.flatMap((line, i) => {
        const m = line.match(/^Size: (.+?) sku: (\S+)/)
        if (!m || i < 2) return []
        return [
          {
            brand: lines[i - 2] ?? "",
            name: lines[i - 1] ?? "",
            size: m[1] ?? "",
            sku: m[2] ?? "",
            price: money(lines[i + 1]),
            regular: money(lines[i + 2]),
          },
        ]
      })
      return { id: o.id, date: o.date, items }
    }),
    returned: [],
  }
}

// Things SSENSE sells that are not clothing: they stay out of the wardrobe.
const HOME = /\bglass\b|bath set|\bmug\b|candle|towel|cutlery|flatware|\brug\b|serum|perfume|fragrance/i

const KNOWN_BRANDS = [
  "Los Angeles Apparel",
  "Rick Owens DRKSHDW",
  "Rick Owens",
  "Carhartt",
  "RRL",
  "Balenciaga",
  "Diesel",
  "Acne Studios",
  "Julius",
  "LU'U DAN",
  "Maison Margiela",
  "Margiela",
  "Schaeffer's Garment Hotel",
  "Greg Ross",
  "Carson Wach",
  "Guidi",
  "A Diciannoveventitre",
  "Salomon",
  "Converse",
  "Birkenstock",
  "Darn Tough",
  "Parts of Four",
  "Garmin",
]

const SIZE = /^(IT \d+(\.5)?|US \d+(x\d+)?|EU \d+|FR \d+|\d{2}x\d{2}|XXS|XS|S|M|L|XL|XXL|[1-6])$/i
const KIND_HINT: Record<string, Kind> = {
  bottoms: "bottom",
  tops: "tee",
  shoes: "shoe",
  socks: "accessory",
  "jewelry/accessories": "accessory",
}

// The Obsidian wardrobe note: groups in **bold**, bullets per brand or model, then "model: color (size), color".
function fromMarkdown(file: string): Piece[] {
  const text = readFileSync(file, "utf8")
  const section = text.split(/^## /m).find((s) => s.startsWith("Current Wardrobe")) ?? text
  const lines = section.split("\n")
  const pieces: Piece[] = []
  let group = ""
  const stack: { depth: number; text: string }[] = []
  lines.forEach((line, i) => {
    const heading = line.match(/^\*\*(.+?)\*\*\s*$/)
    if (heading) {
      group = heading[1] ?? ""
      stack.length = 0
      return
    }
    const bullet = line.match(/^(\s*)-\s+(.*)$/)
    if (!bullet) return
    const depth = (bullet[1] ?? "").length
    const content = (bullet[2] ?? "").trim()
    while (stack.length && (stack[stack.length - 1]?.depth ?? -1) >= depth) stack.pop()
    const next = lines[i + 1]?.match(/^(\s*)-\s+/)
    const hasChildren = next !== undefined && next !== null && (next[1] ?? "").length > depth
    stack.push({ depth, text: content })
    if (hasChildren) return
    const parents = stack.slice(0, -1).map((s) => s.text)
    const brand =
      KNOWN_BRANDS.find((b) => group.toLowerCase() === b.toLowerCase()) ??
      KNOWN_BRANDS.find((b) => parents.some((p) => p.toLowerCase() === b.toLowerCase())) ??
      KNOWN_BRANDS.find((b) => content.toLowerCase().startsWith(b.toLowerCase())) ??
      "Unknown"
    let model = content
    let rest = ""
    // A note in parentheses after the model, before the colon, is a description: keep it as a tag.
    const described = content.match(/^([^:(]+?)\s*\(([^)]*)\)\s*(:.*)?$/)
    const description = described?.[3] ? described[2] : undefined
    const colon = content.indexOf(":")
    if (colon >= 0) {
      model = content.slice(0, colon).trim()
      rest = content.slice(colon + 1).trim()
      if (description) model = model.replace(/\s*\([^)]*\)\s*$/, "")
    }
    if (model.toLowerCase().startsWith(brand.toLowerCase()) && model.length > brand.length)
      model = model.slice(brand.length).trim()
    const hint = KIND_HINT[group.toLowerCase()]
    const base = { brand, sources: ["wardrobe.md"], ...(description ? { tags: [description] } : {}) }
    const kindFor = (name: string): Kind => {
      const k = kindOf(name)
      return k === "tee" && hint ? hint : k
    }
    if (!rest) {
      // "Guidi 795v (795V_N, black, IT 44)" or "Margiela green carpenters".
      const paren = model.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
      const name = (paren?.[1] ?? model).trim()
      const bits = (paren?.[2] ?? "")
        .split(",")
        .map((b) => b.trim())
        .filter(Boolean)
      const size = bits.find((b) => SIZE.test(b))
      const color =
        bits.find((b) => colorFamily(b) && !SIZE.test(b)) ??
        name.match(/\b(black|white|green|blue|brown|gray|navy)\b/i)?.[1]
      const tags = bits.filter((b) => b !== size && b !== color)
      pieces.push(
        piece({
          ...base,
          name,
          kind: kindFor(name),
          ...(color ? { color } : {}),
          ...(size ? { size } : {}),
          ...(tags.length ? { tags } : {}),
        }),
      )
      return
    }
    // "black (M), khaki (M)" or "blue wash, dark blue wash, black selvedge (unbroken in, ~1 year)".
    for (const part of rest
      .split(/,(?![^(]*\))/)
      .map((p) => p.trim())
      .filter(Boolean)) {
      const m = part.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
      const color = (m?.[1] ?? part).trim()
      const inner = m?.[2]?.trim()
      const size = inner && SIZE.test(inner) ? inner : undefined
      const note = inner && !size ? inner : undefined
      pieces.push(
        piece({
          ...base,
          name: model,
          kind: kindFor(model),
          color,
          ...(size ? { size } : {}),
          ...(note ? { notes: note } : {}),
        }),
      )
    }
  })
  return pieces
}

// The old ~/code/wardrobe app's seed data. Official product photos are kept; drawn placeholders are not.
async function fromOldApp(file: string): Promise<Piece[]> {
  type Seed = {
    brand: string
    name: string
    category: string
    colorName: string
    colorHex: string
    asset: string
    tags: string[]
    description: string
    modelNumber?: string
    sourceUrl?: string
  }
  const { seedItems } = (await import(file)) as { seedItems: Seed[] }
  const publicDir = resolve(dirname(file), "../../public")
  const hint: Record<string, Kind> = { Bottoms: "bottom", Shoes: "shoe", Accessories: "accessory", Jackets: "outer" }
  // "Tank top collection" with color "Details to add" are placeholders, not pieces.
  return seedItems
    .filter((s) => !/collection$/i.test(s.name) && !/details to add/i.test(s.colorName))
    .map((s) => {
      const photo = s.asset.startsWith("/assets/official/") ? join(publicDir, s.asset) : undefined
      const k = kindOf(s.name)
      return piece({
        brand: s.brand,
        name: s.name,
        kind: k === "tee" && hint[s.category] ? (hint[s.category] as Kind) : k,
        color: s.colorName,
        colorHex: s.colorHex,
        ...(photo && existsSync(photo) ? { photo } : {}),
        ...(s.sourceUrl ? { url: s.sourceUrl } : {}),
        tags: [...s.tags, ...(s.modelNumber ? [s.modelNumber] : [])],
        ...(s.description ? { notes: s.description } : {}),
        sources: ["old-app"],
      })
    })
}

// A Rack export (JSON or CSV), for a round trip or another person's catalog.
const fromExport = (file: string): Piece[] =>
  piecesFromText(readFileSync(file, "utf8"), file.endsWith(".json") ? "json" : "csv")

const expandHome = (path: string): string => (path.startsWith("~/") ? join(homedir(), path.slice(2)) : path)

export { fromOrders, ordersFromText, fromMarkdown, fromOldApp, fromExport, expandHome }
