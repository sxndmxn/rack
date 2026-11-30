// The Color filter: each piece's main color, as colorsOf in the recommender names it, with counts.

import { COLORS, colorsOf } from "@micro/recommender/classify"
import { type FilterOption, presentOptions } from "./filter"
import { readParam } from "./url"

const CHOICES: FilterOption<string>[] = [
  { value: "all", label: "All" },
  ...COLORS.map(([family]) => ({ value: family, label: family.charAt(0).toUpperCase() + family.slice(1) })),
  { value: "other", label: "Other" },
]

// SSENSE's supplier color first, then the name. "other": neither names a color Rack knows.
const colorOf = (color: string | null | undefined, name: string): string =>
  colorsOf(color ?? "")[0] ?? colorsOf(name)[0] ?? "other"

// The word for a card, or null when the color is not known.
const colorLabel = (color: string): string | null =>
  color === "other" ? null : (CHOICES.find((c) => c.value === color)?.label ?? null)

const colorOptions = (colors: string[]) => presentOptions(CHOICES, colors, "all")

const readColor = (): string =>
  readParam(
    "color",
    CHOICES.map((c) => c.value),
  )

export { colorOf, colorLabel, colorOptions, readColor }
