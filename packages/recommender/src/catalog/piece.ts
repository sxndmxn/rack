// One piece of clothing you own (or returned, or sold). The catalog is a folder of Obsidian notes, one per piece.

import { colorFamily, kind as kindOf, type Kind, norm } from "../classify.ts"
import type { Measures } from "../measures.ts"

type Status = "owned" | "returned" | "sold" | "check"

type Piece = {
  brand: string
  name: string
  kind: Kind
  color?: string
  colorHex?: string
  size?: string
  measurements?: Measures
  fabric?: string
  origin?: string
  price?: number
  regular?: number
  acquired?: string
  sku?: string
  url?: string
  photo?: string
  tags?: string[]
  sources: string[]
  status: Status
  notes?: string
}

// Field order in the note frontmatter and in CSV exports.
const FIELDS = [
  "brand",
  "name",
  "kind",
  "color",
  "colorHex",
  "size",
  "measurements",
  "fabric",
  "origin",
  "price",
  "regular",
  "acquired",
  "sku",
  "url",
  "photo",
  "tags",
  "sources",
  "status",
] as const satisfies readonly (keyof Piece)[]

const piece = (fields: Partial<Piece> & Pick<Piece, "brand" | "name">): Piece => ({
  kind: kindOf(fields.name),
  sources: [],
  status: "owned",
  ...fields,
})

// Note file name: brand, name, color and size, with characters that file systems and Obsidian reject replaced.
const fileName = (p: Piece): string =>
  [p.brand, p.name, p.color, p.size]
    .filter(Boolean)
    .join(" - ")
    .replace(/[\\/:*?"<>|#^[\]]/g, "-")
    .replace(/\s+/g, " ")
    .trim()

const BRAND_ALIASES: [RegExp, string][] = [
  [/^(maison )?margiela$/, "maison margiela"],
  [/^a ?diciannoveventitre$|^a1923$/, "a diciannoveventitre"],
  [/^(rick owens )?drkshdw$/, "rick owens drkshdw"],
]

const brandKey = (brand: string): string => {
  const b = norm(brand)
  for (const [re, canonical] of BRAND_ALIASES) if (re.test(b)) return canonical
  return b
}

const STOP = new Set(["the", "and", "with", "of", "a", "in", "fit", "mens", "men", "s", "all"])

// Words every garment of a kind shares. They say nothing about which model a piece is.
const GENERIC = new Set([
  "t",
  "shirt",
  "tee",
  "tshirt",
  "top",
  "tank",
  "long",
  "sleeve",
  "short",
  "ss",
  "ls",
  "jean",
  "pant",
  "trouser",
  "short",
  "boot",
  "sneaker",
  "shoe",
  "jacket",
  "sweater",
  "hoodie",
  "denim",
  "cotton",
  "leather",
  "basic",
  "classic",
  "unisex",
])

const nameTokens = (p: Pick<Piece, "name" | "brand">): Set<string> => {
  const brandWords = new Set(norm(p.brand).split(" "))
  return new Set(
    norm(p.name)
      .split(" ")
      .filter((t) => t && !STOP.has(t) && !brandWords.has(t) && !colorFamily(t))
      .map((t) => t.replace(/s$/, ""))
      .filter((t) => !GENERIC.has(t)),
  )
}

const COLOR_SYNONYMS: Record<string, string> = {
  cream: "offwhite",
  ecru: "offwhite",
  ivory: "offwhite",
  bone: "offwhite",
  washed: "wash",
}

// Color words, so "chocolate brown" matches "brown" but "khaki" does not match "brown".
const colorWords = (color: string | undefined): Set<string> =>
  new Set(
    norm(color ?? "")
      .replace(/\boff white\b/g, "offwhite")
      .split(" ")
      .filter((w) => w && !["and", "with", "all", "dark", "light"].includes(w))
      .map((w) => COLOR_SYNONYMS[w] ?? w),
  )

// Same color: the same family where both have one, and at least half the words of the shorter name shared.
function colorMatch(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return true
  const fa = colorFamily(a)
  const fb = colorFamily(b)
  if (fa && fb && fa !== fb) return false
  const wa = colorWords(a)
  const wb = colorWords(b)
  const shared = [...wa].filter((w) => wb.has(w)).length
  if (shared / Math.max(1, Math.min(wa.size, wb.size)) < 0.5) return false
  // "gold acid wash" against "acid washed brass": each side names a different metal or color.
  const onlyA = [...wa].filter((w) => !wb.has(w) && isColorWord(w))
  const onlyB = [...wb].filter((w) => !wa.has(w) && isColorWord(w))
  return (
    !onlyA.length ||
    !onlyB.length ||
    onlyA.some((x) => onlyB.some((y) => colorFamily(x) && colorFamily(x) === colorFamily(y)))
  )
}

const METALS = new Set(["gold", "brass", "silver", "copper", "bronze", "steel", "onyx", "offwhite"])
const isColorWord = (w: string) => METALS.has(w) || colorFamily(w) !== null

const sizeKey = (size: string | undefined): string | undefined =>
  size
    ? norm(size)
        .replace(/^waist /, "")
        .replace(/^(us|it|eu|fr|jp) /, "$1")
    : undefined

export { type Status, type Piece, FIELDS, piece, fileName, brandKey, nameTokens, colorWords, colorMatch, sizeKey }
