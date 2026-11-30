type Section = "bottoms" | "shoes" | "outerwear" | "tops" | "one-pieces"

type Measurements = Record<string, number>

type SizeRow = {
  size: string
  conversion: string
  stock: number
  m: Measurements
}

type Item = {
  path: string
  url: string
  section: Section
  size: string
  note?: string
  warn?: string
  saved?: boolean
  sku: string
  brand: string
  name: string
  category: string | null
  season: string | null
  origin: string | null
  composition: string | null
  color: string | null
  summary: string | null
  features: string[]
  model: string | null
  images: string[]
  price: { now: number | null; regular: number | null; unchecked?: boolean }
  sizes: SizeRow[]
}

type Ref = {
  label: string
  path?: string
  size?: string
  source: string
  sections: Section[]
  compare: string[]
  m: Measurements
}

type Data = {
  checkedAt: string
  refs: Record<string, Ref>
  items: Item[]
}

export { type Section, type Measurements, type SizeRow, type Item, type Ref, type Data }
