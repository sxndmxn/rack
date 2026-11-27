import type { Data, Item, Measurements, Ref, SizeRow } from "./types"

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

export const money = (n: number) => usd.format(n)

export const discount = (item: Item) =>
  item.price.regular > item.price.now ? Math.round((1 - item.price.now / item.price.regular) * 100) : 0

export const sizeLabel = (size: string) => size.replace(/^WAIST /, "")

export const sizeWithConversion = (row: SizeRow) => {
  const conversion = row.conversion.split("=")[1]?.trim()
  const label = sizeLabel(row.size)
  return conversion && conversion !== row.size ? `${label} = ${sizeLabel(conversion)}` : label
}

export const stockLabel = (stock: number) => (stock === 0 ? "SOLD OUT" : `${stock} LEFT`)

export const cm = (value: number | undefined) => (value === undefined ? "--" : String(Math.round(value)))

export const delta = (a: number | undefined, b: number | undefined) => {
  if (a === undefined || b === undefined) return "--"
  const d = Math.round(a) - Math.round(b)
  return d > 0 ? `+${d}` : String(d)
}

export const METRIC_ORDER = ["waist", "rise", "inseam", "leg_opening", "chest", "shoulder", "length", "sleeve_length", "height_of_hood"]

export const METRIC_LABEL: Record<string, string> = {
  waist: "Waist",
  rise: "Rise",
  inseam: "Inseam",
  leg_opening: "Hem",
  chest: "Chest",
  shoulder: "Shoulder",
  length: "Length",
  sleeve_length: "Sleeve",
  height_of_hood: "Hood",
}

export const metricsOf = (sizes: SizeRow[]) => {
  const present = new Set(sizes.flatMap((row) => Object.keys(row.m)))
  return [...METRIC_ORDER.filter((key) => present.has(key)), ...[...present].filter((key) => !METRIC_ORDER.includes(key))]
}

export const pickRow = (item: Item) => item.sizes.find((row) => row.size === item.size)

export const refFor = (data: Data, item: Item): Ref | undefined =>
  Object.values(data.refs).find((ref) => ref.sections.includes(item.section))

export const headline = (m: Measurements, ref: Ref | undefined) => {
  if (!ref) return null
  const parts = ref.compare
    .slice(0, 2)
    .filter((key) => m[key] !== undefined)
    .map((key) => `${(METRIC_LABEL[key] ?? key).toUpperCase()} ${cm(m[key])} ${delta(m[key], ref.m[key])}`)
  return parts.length ? parts.join(" · ") : null
}

export const checkedLabel = (iso: string) =>
  new Date(iso)
    .toLocaleString("en-US", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZoneName: "short" })
    .toUpperCase()

export const typeLabel = (category: string | null) => (category ? category.replace(/-/g, " ").toUpperCase() : "--")

export const imageAt = (template: string, width: number) => template.replace("{w}", String(width))
