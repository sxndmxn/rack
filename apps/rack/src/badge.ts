// Birth-chart badges: one card line naming the placement a piece fits best and the words that fit,
// for example "VENUS · LEATHER, BLACK". Only with a chart, and only when the fit is strong.

import { bestTheme, type PieceFacts, type Placement } from "@micro/recommender/chart"
import { chartFile } from "./data"

// Fabric families as a person names them.
const WORDS: Record<string, string> = { bast: "linen", cellulose: "silk, viscose" }

const badgeText = (placement: Placement, words: string[]) =>
  `${placement} · ${words.map((w) => WORDS[w] ?? w).join(", ")}`.toUpperCase()

// For pieces the page knows only by name, color and fabric (picks, wardrobe).
function badgeFor(piece: PieceFacts): string | null {
  const themes = chartFile?.themes ?? []
  const best = themes.length ? bestTheme(themes, piece) : null
  return best ? badgeText(best.placement, best.words) : null
}

export { badgeText, badgeFor }
