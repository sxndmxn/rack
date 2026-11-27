export type Section = "bottoms" | "shoes" | "outerwear" | "tops"

export type Measurements = Record<string, number>

export type SizeRow = {
  size: string
  conversion: string
  stock: number
  m: Measurements
}

export type Item = {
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
  price: { now: number; regular: number; unchecked?: boolean }
  sizes: SizeRow[]
}

export type Ref = {
  label: string
  path: string
  size: string
  source: string
  sections: Section[]
  compare: string[]
  m: Measurements
}

export type Data = {
  checkedAt: string
  refs: Record<string, Ref>
  items: Item[]
}
