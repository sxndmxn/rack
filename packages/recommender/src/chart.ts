// Birth-chart mode. Each sign gives a style theme in Rack's own words: color families (COLORS), main fabrics
// (mainFabric), cut words (silhouettes) and designer themes (THEMES in designers.ts). Each placement weighs its theme.
// This is generic astrology and holds no personal data. A person's chart lives only in their profile.json.

import { colorsOf, mainFabric, silhouettes } from "./classify.ts"

const SIGNS = [
  "aries",
  "taurus",
  "gemini",
  "cancer",
  "leo",
  "virgo",
  "libra",
  "scorpio",
  "sagittarius",
  "capricorn",
  "aquarius",
  "pisces",
] as const
type Sign = (typeof SIGNS)[number]

// Venus is taste, the Rising sign is the first look, the Sun is the core, Mars is edge and the Moon is comfort.
const PLACEMENTS = { venus: 0.35, rising: 0.25, sun: 0.2, mars: 0.1, moon: 0.1 } as const
type Placement = keyof typeof PLACEMENTS
type Chart = Partial<Record<Placement, Sign>>

type Element = "fire" | "earth" | "air" | "water"
type Style = { element: Element; colors: string[]; fabrics: string[]; cuts: string[]; themes: string[]; mood: string }

const STYLE: Record<Sign, Style> = {
  aries: {
    element: "fire",
    colors: ["red", "black"],
    fabrics: ["leather", "denim"],
    cuts: ["moto", "biker", "cropped", "boxy"],
    themes: ["sportswear", "military", "punk", "streetwear"],
    mood: "bold, quick, sharp",
  },
  taurus: {
    element: "earth",
    colors: ["green", "brown", "beige"],
    fabrics: ["wool", "cotton", "bast"],
    cuts: ["relaxed", "loose", "straight"],
    themes: ["craft", "heritage", "knitwear", "minimal"],
    mood: "tactile, rich, calm",
  },
  gemini: {
    element: "air",
    colors: ["yellow", "white", "blue"],
    fabrics: ["cotton", "synthetic"],
    cuts: ["cropped", "slim", "boxy"],
    themes: ["streetwear", "art", "unisex", "sportswear"],
    mood: "light, playful, mixed",
  },
  cancer: {
    element: "water",
    colors: ["white", "gray", "blue"],
    fabrics: ["cotton", "bast", "cellulose"],
    cuts: ["relaxed", "loose", "washed"],
    themes: ["vintage", "heritage", "romantic", "knitwear"],
    mood: "soft, nostalgic, protective",
  },
  leo: {
    element: "fire",
    colors: ["metallic", "orange", "yellow", "red"],
    fabrics: ["leather", "cellulose", "wool"],
    cuts: ["oversized", "flare", "wide"],
    themes: ["tailoring", "art", "western"],
    mood: "dramatic, warm, statement",
  },
  virgo: {
    element: "earth",
    colors: ["beige", "white", "gray", "brown"],
    fabrics: ["cotton", "bast", "wool"],
    cuts: ["straight", "tapered", "slim", "pleated"],
    themes: ["minimal", "workwear", "craft", "tailoring"],
    mood: "precise, clean, practical",
  },
  libra: {
    element: "air",
    colors: ["pink", "blue", "white", "beige"],
    fabrics: ["cellulose", "wool", "cotton"],
    cuts: ["pleated", "straight", "relaxed"],
    themes: ["tailoring", "romantic", "minimal", "art"],
    mood: "balanced, elegant, graceful",
  },
  scorpio: {
    element: "water",
    colors: ["black", "red", "purple"],
    fabrics: ["leather", "denim", "synthetic"],
    cuts: ["coated", "waxed", "distressed", "slim", "drop"],
    themes: ["dark", "avant-garde", "punk", "leather"],
    mood: "intense, dark, magnetic",
  },
  sagittarius: {
    element: "fire",
    colors: ["purple", "blue", "orange", "brown"],
    fabrics: ["cotton", "denim", "synthetic"],
    cuts: ["cargo", "relaxed", "wide", "loose"],
    themes: ["outdoor", "technical", "western", "sportswear"],
    mood: "free, adventurous, loose",
  },
  capricorn: {
    element: "earth",
    colors: ["black", "gray", "brown"],
    fabrics: ["wool", "leather"],
    cuts: ["straight", "slim", "double", "long"],
    themes: ["tailoring", "heritage", "workwear", "minimal"],
    mood: "structured, serious, lasting",
  },
  aquarius: {
    element: "air",
    colors: ["blue", "metallic", "white"],
    fabrics: ["synthetic", "denim"],
    cuts: ["oversized", "boxy", "cropped", "drop"],
    themes: ["avant-garde", "technical", "unisex", "art"],
    mood: "futurist, odd, cool",
  },
  pisces: {
    element: "water",
    colors: ["blue", "purple", "green", "white"],
    fabrics: ["cellulose", "bast", "cotton"],
    cuts: ["loose", "flare", "wide", "washed", "pleated"],
    themes: ["romantic", "art", "vintage", "avant-garde"],
    mood: "fluid, dreamy, soft",
  },
}

type Theme = Style & { placement: Placement; sign: Sign; weight: number }

// The chart's themes, heaviest placement first.
function themesOf(chart: Chart): Theme[] {
  return (Object.keys(PLACEMENTS) as Placement[]).flatMap((placement) => {
    const sign = chart[placement]
    return sign ? [{ placement, sign, weight: PLACEMENTS[placement], ...STYLE[sign] }] : []
  })
}

// What Rack knows about a piece. Designer themes come from designers.json; pages without it leave them out.
type PieceFacts = { name: string; color?: string | null; composition?: string | null; designerThemes?: string[] }

type Match = { score: number; words: string[] }

// How well a piece fits one theme, 0 to 1: color 35 %, fabric 25 %, cut 20 %, designer themes 20 %.
// A page without designer themes scores those 20 % as 0, so a badge always means the same thing: color, fabric and
// one more (the cut, or the designer).
function themeMatch(theme: Theme, piece: PieceFacts): Match {
  const colors = colorsOf(`${piece.color ?? ""} ${piece.name}`)
  const fabric = mainFabric(piece.composition, piece.name)
  const cuts = silhouettes(piece.name)
  const color = colors.find((c) => theme.colors.includes(c))
  const fits = fabric !== null && theme.fabrics.includes(fabric)
  const cut = cuts.find((c) => theme.cuts.includes(c))
  const shared = (piece.designerThemes ?? []).filter((t) => theme.themes.includes(t))
  const score = (color ? 0.35 : 0) + (fits ? 0.25 : 0) + (cut ? 0.2 : 0) + 0.2 * Math.min(1, shared.length / 2)
  const words = [...(fits && fabric ? [fabric] : []), ...(color ? [color] : []), ...(cut ? [cut] : [])]
  return { score, words }
}

// The whole chart's fit for a piece: each theme's match by its placement's weight.
function chartFit(themes: Theme[], piece: PieceFacts): number {
  const total = themes.reduce((sum, t) => sum + t.weight, 0)
  return total ? themes.reduce((sum, t) => sum + t.weight * themeMatch(t, piece).score, 0) / total : 0
}

// The theme a piece fits best, when it fits well enough to say so on its card.
function bestTheme(themes: Theme[], piece: PieceFacts, threshold = 0.7): (Match & { placement: Placement }) | null {
  const best = themes
    .map((t) => ({ placement: t.placement, ...themeMatch(t, piece) }))
    .toSorted((a, b) => b.score - a.score)[0]
  return best && best.score >= threshold ? best : null
}

export {
  SIGNS,
  type Sign,
  PLACEMENTS,
  type Placement,
  type Chart,
  type Theme,
  type PieceFacts,
  themesOf,
  themeMatch,
  chartFit,
  bestTheme,
}
