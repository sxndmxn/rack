// Turns names and fabric text into features: kind, color family, fabric family, silhouette words.
// Order matters: "denim jacket" is outerwear, "leather pants" is a bottom.

const KINDS = ["bottom", "shoe", "outer", "knit", "shirt", "tee", "dress", "jumpsuit", "bodysuit", "accessory"] as const
type Kind = (typeof KINDS)[number]

const SHOE =
  /\bboots?\b|sneakers?|loafers?|derbys?|sandals?|slides?|\bshoes?\b|mules?|trainers?|runners?|geobasket|creepers?|sneaks|\bgats?\b|birkenstock|converse|xt-6|\bheels?\b|\bpumps?\b|\bflats\b|ballerinas?|mary janes?|clogs?|espadrilles?/i
const ACCESSORY =
  /\bbags?\b|tote|wallet|card holder|\bbelts?\b|\brings?\b|bracelets?|necklace|sunglasses|\bwatch\b|\bcap\b|beanie|\bhat\b|scarf|gloves?|\bsocks?\b|earrings?|clutch|pouch/i
const BOTTOM =
  /jeans|pants|trousers|shorts|leggings?|cargo|joggers?|sweatpants|chinos?|belas|skirt|boxers?|double knees?|carpenters?/i
const OUTER =
  /\b(jackets?|(?:pea|over|rain|top|great|waist|trench|duffel|duffle)?coats?|bombers?|blousons?|parkas?|(?:waist)?vests?|gilets?|overshirts?|liners?|anoraks?|windbreakers?|capes?|trenches|trench|blazers?)\b/i
const KNIT = /sweater|cardigan|knit|crewneck|turtleneck|pullover|hoodie|sweatshirt|zip-up/i

function kind(name: string): Kind {
  if (SHOE.test(name)) return "shoe"
  if (ACCESSORY.test(name)) return "accessory"
  if (/\bjumpsuits?\b/i.test(name)) return "jumpsuit"
  if (/\bbodysuits?\b/i.test(name)) return "bodysuit"
  if (/\bdress(?:es)?\b/i.test(name) && !/\bdress (?:shirts?|pants|trousers)\b/i.test(name)) return "dress"
  if (OUTER.test(name) && !/t-shirt|tank/i.test(name)) return "outer"
  if (BOTTOM.test(name) && !/\b(?:hoodies?|sweaters?|pullovers?|cardigans?)\b|shirts?\b/i.test(name)) return "bottom"
  if (KNIT.test(name)) return "knit"
  if (/\bshirt\b|henley|button|blouse/i.test(name) && !/t-shirt/i.test(name)) return "shirt"
  return "tee"
}

const COLOR_FAMILIES: [RegExp, string][] = [
  [/\b(black|onyx|jet)\b/i, "black"],
  [/\b(off-white|cream|ecru|ivory|bone|white)\b/i, "white"],
  [/\b(gr[ae]y|charcoal|silver|dust)\b/i, "gray"],
  [/\b(navy|indigo|blue|denim)\b/i, "blue"],
  [/\b(brown|chocolate|taupe|tan|beige|khaki|sand|camel|desert)\b/i, "brown"],
  [/\b(green|olive|army|forest|moss)\b/i, "green"],
  [/\b(red|burgundy|maroon|pink)\b/i, "red"],
]

function colorFamily(text: string): string | null {
  for (const [re, family] of COLOR_FAMILIES) if (re.test(text)) return family
  return null
}

// Colors as a person names them, for filters and the block list. colorFamily stays as it is: brand scores use it.
const COLORS: [string, RegExp][] = [
  ["black", /\b(black|onyx|jet|noir)\b/i],
  ["white", /\b(white|off-white|ivory|ecru|cream|chalk|bone|milk)\b/i],
  ["gray", /\b(gr[ae]y|charcoal|ash|smoke|slate|graphite|heather|dust|pewter|anthracite)\b/i],
  ["beige", /\b(beige|tan|sand|khaki|stone|camel|oat|oatmeal|taupe|nude|natural|desert)\b/i],
  ["brown", /\b(brown|chocolate|coffee|mocha|espresso|cognac|tobacco|chestnut|walnut|mahogany)\b/i],
  ["blue", /\b(blue|navy|indigo|cobalt|azure|teal|sky|cyan)\b/i],
  ["green", /\b(green|olive|army|forest|moss|sage|mint|emerald|ivy)\b/i],
  ["red", /\b(red|burgundy|maroon|wine|bordeaux|crimson|scarlet|oxblood|cherry)\b/i],
  ["pink", /\b(pink|rose|fuchsia|magenta|blush|salmon|coral)\b/i],
  ["purple", /\b(purple|violet|lilac|lavender|plum|mauve|aubergine)\b/i],
  ["yellow", /\b(yellow|mustard|lemon|butter|ochre)\b/i],
  ["orange", /\b(orange|rust|tangerine|amber)\b/i],
  ["metallic", /\b(silver|gold|metallic|gunmetal|chrome|bronze|copper|brass)\b/i],
]

// Every color the text names, in the order it names them: "Black & Green" is black, then green.
function colorsOf(text: string): string[] {
  return COLORS.flatMap(([family, re]) => {
    const at = text.search(re)
    return at < 0 ? [] : [[family, at] as const]
  })
    .toSorted((a, b) => a[1] - b[1])
    .map(([family]) => family)
}

const FABRICS: [RegExp, string][] = [
  [/lambskin|calfskin|cowskin|sheepskin|shearling|goatskin|nubuck|horse leather|leather|suede/i, "leather"],
  [/denim|jeans/i, "denim"],
  [/wool|cashmere|mohair|alpaca/i, "wool"],
  [/ramie|linen|hemp/i, "bast"],
  [/silk|cupro|viscose|lyocell|modal|acetate|rayon|tencel/i, "cellulose"],
  [/polyester|nylon|polyamide|elastane|polyurethane|acrylic|spandex|rubber/i, "synthetic"],
  [/cotton|canvas|moleskin|jersey|twill/i, "cotton"],
]

function fabricFamily(text: string): string | null {
  for (const [re, family] of FABRICS) if (re.test(text)) return family
  return null
}

// The main cloth of a piece, as a person would name it. Leather and denim count wherever they show. Otherwise the largest
// share of the first part (body, shell or upper) counts, so 3 % elastane or a polyester lining does not.
// fabricFamily stays as it is: the brand scores use its first match.
function mainFabric(composition: string | null | undefined, name = ""): string | null {
  const text = composition ?? ""
  const main = text.split(/\.\s/)[0] ?? ""
  const look = fabricFamily(`${main} ${name}`)
  if (look === "leather" || look === "denim") return look
  const [largest] = [...main.matchAll(/(\d+)\s*%\s*([^,.]+)/g)].toSorted((a, b) => Number(b[1]) - Number(a[1]))
  return fabricFamily(largest?.[2] ?? "") ?? fabricFamily(text) ?? look
}

const SILHOUETTES =
  /\b(wide|flared?|bootcut|baggy|loose|relaxed|oversized|boxy|cropped|long|slim|skinny|straight|tapered|cargo|double|drop|pleated|plisse|carpenter|work(?:wear)?|military|bomber|moto|biker|rib(?:bed)?|tank|distressed|coated|waxed|washed|raw)\b/gi

function silhouettes(text: string): string[] {
  return [
    ...new Set([...text.matchAll(SILHOUETTES)].map((m) => (m[1] ?? "").toLowerCase().replace(/^flared$/, "flare"))),
  ]
}

// Price tiers in USD, full price.
function tier(price: number | null | undefined): string | null {
  if (!price) return null
  if (price < 300) return "under-300"
  if (price < 700) return "300-700"
  if (price < 1500) return "700-1500"
  return "over-1500"
}

// The garment within a kind: jeans and shorts are both bottoms but never the same piece.
const GARMENTS: [RegExp, string][] = [
  [/\bjumpsuits?\b/i, "jumpsuit"],
  [/\bbodysuits?\b/i, "bodysuit"],
  [/\bdress(?:es)?\b(?! (?:shirt|pants|trousers|shoe))/i, "dress"],
  [/\bleggings?\b/i, "leggings"],
  [/shorts|boxers/i, "shorts"],
  [/jeans/i, "jeans"],
  [/sweatpants|joggers|track pants/i, "sweatpants"],
  [/pants|trousers|carpenters?|double knees?|cargo/i, "trousers"],
  [/tank/i, "tank"],
  [/long sleeve|longsleeve|\bls\b/i, "long sleeve"],
  [/henley/i, "henley"],
  [/hoodie/i, "hoodie"],
  [/sweater|crewneck|knit|sweatshirt/i, "sweater"],
  [/t-shirt|\btee\b|tees\b|t-shirts/i, "t-shirt"],
  [/boots?/i, "boots"],
  [/sneakers?|trainers?|all star|gats?\b|replica/i, "sneakers"],
  [/derbys?|oxfords?|loafers?/i, "derbys"],
  [/sandals?|arizona/i, "sandals"],
  [/socks?/i, "socks"],
  [/bracelets?/i, "bracelet"],
  [/\brings?\b/i, "ring"],
  [/watch/i, "watch"],
]

function garment(name: string): string | null {
  for (const [re, g] of GARMENTS) if (re.test(name)) return g
  return null
}

const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

export {
  KINDS,
  type Kind,
  kind,
  colorFamily,
  COLORS,
  colorsOf,
  fabricFamily,
  mainFabric,
  silhouettes,
  tier,
  garment,
  norm,
}
