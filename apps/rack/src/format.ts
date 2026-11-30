import type { Data, Item, Measurements, Ref, SizeRow } from "./types"

const usd = new Intl.NumberFormat(undefined, {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

const money = (n: number) => usd.format(n)

const discount = (item: Item) =>
  item.price.now != null && item.price.regular != null && item.price.regular > item.price.now
    ? Math.round((1 - item.price.now / item.price.regular) * 100)
    : 0

const sizeLabel = (size: string) => size.replace(/^WAIST /, "")

const sizeWithConversion = (row: SizeRow) => {
  const conversion = row.conversion.split("=")[1]?.trim()
  const label = sizeLabel(row.size)
  return conversion && conversion !== row.size ? `${label} = ${sizeLabel(conversion)}` : label
}

const stockLabel = (stock: number) => (stock === 0 ? "SOLD OUT" : `${stock} LEFT`)

const cm = (value: number | undefined) => (value === undefined ? "--" : String(Math.round(value)))

const delta = (a: number | undefined, b: number | undefined) => {
  if (a === undefined || b === undefined) return "--"
  const d = Math.round(a - b)
  return d > 0 ? `+${d}` : String(d)
}

const METRIC_ORDER = [
  "waist",
  "rise",
  "inseam",
  "leg_opening",
  "chest",
  "shoulder",
  "length",
  "sleeve_length",
  "height_of_hood",
]

const METRIC_LABEL: Record<string, string> = {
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

const metricsOf = (sizes: SizeRow[]) => {
  const present = new Set(sizes.flatMap((row) => Object.keys(row.m)))
  return [
    ...METRIC_ORDER.filter((key) => present.has(key)),
    ...[...present].filter((key) => !METRIC_ORDER.includes(key)),
  ]
}

const pickRow = (item: Item) => item.sizes.find((row) => row.size === item.size)

const refFor = (data: Data, item: Item): Ref | undefined =>
  Object.values(data.refs).find((ref) => ref.sections.includes(item.section))

// The fit at a glance, from the size's fit measurements (the first two compared). With a verdict (a like-for-like
// reference, no warning): "FITS YOURS" within 2 cm, else only the metrics that are off ("WAIST +3 VS YOURS").
// Without one (a jacket against your tee, which should be larger): every metric, with no verdict.
const FIT_ROOM_CM = 2

const headline = (m: Measurements, ref: Ref | undefined, verdict: boolean) => {
  if (!ref) return null
  const keys = ref.compare.slice(0, 2).filter((key) => m[key] !== undefined && ref.m[key] !== undefined)
  if (!keys.length) return null
  const signed = (key: string) => `${(METRIC_LABEL[key] ?? key).toUpperCase()} ${delta(m[key], ref.m[key])}`
  if (!verdict) return `${keys.map(signed).join(" · ")} VS YOURS`
  const off = keys.filter((key) => Math.abs(Math.round((m[key] ?? 0) - (ref.m[key] ?? 0))) > FIT_ROOM_CM)
  return off.length ? `${off.map(signed).join(" · ")} VS YOURS` : "FITS YOURS"
}

const checkedLabel = (iso: string) =>
  new Date(iso)
    .toLocaleString(undefined, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    })
    .toUpperCase()

const typeLabel = (category: string | null) => (category ? category.replace(/-/g, " ").toUpperCase() : "--")

const imageAt = (template: string, width: number) => template.replace("{w}", String(width))

// Typographic characters for supplier text: inch marks, curly quotes, apostrophes, ellipsis,
// and no line break between a number and its unit.
const typo = (text: string) =>
  text
    .replace(/(\d)"/g, "$1\u2033")
    .replace(/"([^"]*)"/g, "\u201c$1\u201d")
    .replace(/(\w)'(\w)/g, "$1\u2019$2")
    .replace(/\.\.\./g, "\u2026")
    .replace(/(\d) (cm|ft|oz|%)(?!\w)/g, "$1\u00a0$2")

const pad2 = (n: number) => String(n).padStart(2, "0")

const sizeNumber = (size: string) => Number.parseFloat(size.replace(/^[^\d]*/, ""))

// SSENSE lists half sizes out of order (IT 42 before IT 41.5), so sort when every size is a number.
const bySize = (sizes: SizeRow[]) =>
  sizes.every((row) => !Number.isNaN(sizeNumber(row.size)) && !row.size.includes("x"))
    ? sizes.toSorted((a, b) => sizeNumber(a.size) - sizeNumber(b.size))
    : sizes

export {
  money,
  discount,
  sizeLabel,
  sizeWithConversion,
  stockLabel,
  cm,
  delta,
  METRIC_LABEL,
  metricsOf,
  pickRow,
  refFor,
  headline,
  checkedLabel,
  typeLabel,
  imageAt,
  typo,
  pad2,
  bySize,
}
