// Designer profiles: what SSENSE writes about each designer, kept whole, and the facts rules pull from it.
// Rack uses them in brand scores (the "story" part). No view shows the text.
// Everything after `description` is derived again on every run, so better rules never need a new SSENSE read.

type Role = "founder" | "designer" | "creative director"
type Person = { name: string; role: Role }

type DesignerProfile = {
  slug: string
  name: string
  // The page's h1 ("424 for Men"): proof that the text belongs to this designer.
  heading: string | null
  description: string | null
  readAt: string | null
  people: Person[]
  founded: number | null
  base: { city: string | null; country: string | null }
  themes: string[]
  keywords: string[]
}

type DesignersFile = {
  version: 1
  gender: "men" | "women"
  builtAt: string
  designers: Record<string, DesignerProfile>
}

// The fixed theme vocabulary. A theme applies when its words appear in the text.
const THEMES: [string, RegExp][] = [
  ["avant-garde", /avant-garde|\bconceptual|deconstruct|experiment|subvers|\bradical/i],
  ["minimal", /minimal|pared[- ]back|understated|clean lines|restrain|\bessential/i],
  ["tailoring", /tailor|suiting|savile row|bespoke|sartorial/i],
  ["workwear", /workwear|utilitarian|\butility|industrial|carpenter|\bchore\b|work jacket|\bworker/i],
  ["military", /military|\barmy\b|\bcombat|\buniforms?\b|\bfatigues?\b|\bcargo/i],
  ["streetwear", /streetwear|\bskate|street culture|youth culture|subculture|\bgraphics?\b/i],
  ["sportswear", /sportswear|athletic|\bsports?\b|tracksuit|track pants|football|basketball|\brunning\b/i],
  ["outdoor", /outdoor|mountain|hiking|\btrails?\b|alpine|expedition|camping/i],
  ["technical", /technical|\bperformance|gore-tex|waterproof|weatherproof|\bfunctional/i],
  ["denim", /denim|\bjeans\b|five-pocket|selvedge|trucker/i],
  ["leather", /leather|shearling|\bsuede/i],
  ["knitwear", /\bknit|cashmere|mohair|\bwool|alpaca/i],
  ["craft", /craft|artisan|handmade|hand-made|\batelier|savoir-faire|hand-finished|hand-dyed|\bhand-/i],
  ["heritage", /heritage|historic|century|legacy|\btradition|\bsince (18|19)\d\d/i],
  ["dark", /\bdark|gothic|\bgoth\b|apocalyp|\bbrutal|macabre|\bshadow|nocturnal/i],
  ["punk", /\bpunk|grunge|\brebel|irreveren|anarch|\bdistress|\bdestroyed/i],
  ["romantic", /romantic|feminin|delicate|\blace\b|floral|poetic|ruffle/i],
  ["western", /western|americana|cowboy|\branch|frontier/i],
  ["vintage", /vintage|archiv|\bretro|nostalg|reissue/i],
  ["sustainable", /sustainab|recycl|\borganic|upcycl|deadstock|\beco-|responsib|circular/i],
  ["art", /\bart\b|\barts\b|\bartists?\b|artistic|gallery|painting|sculpt/i],
  ["unisex", /unisex|genderless|gender-fluid|gender fluid|androgyn|non-binary/i],
]

// Fashion cities and the country each one is in. Longer names first, so "New York City" wins over "York".
const CITIES: Record<string, string> = {
  "Los Angeles": "United States",
  "New York": "United States",
  Brooklyn: "United States",
  "San Francisco": "United States",
  Chicago: "United States",
  Portland: "United States",
  Detroit: "United States",
  Atlanta: "United States",
  Miami: "United States",
  Seattle: "United States",
  Austin: "United States",
  Nashville: "United States",
  Paris: "France",
  Marseille: "France",
  Lyon: "France",
  Milan: "Italy",
  Florence: "Italy",
  Rome: "Italy",
  Naples: "Italy",
  Venice: "Italy",
  Turin: "Italy",
  Bologna: "Italy",
  Biella: "Italy",
  Como: "Italy",
  London: "United Kingdom",
  Manchester: "United Kingdom",
  Glasgow: "United Kingdom",
  Edinburgh: "United Kingdom",
  Dublin: "Ireland",
  Tokyo: "Japan",
  Osaka: "Japan",
  Kyoto: "Japan",
  Okayama: "Japan",
  Kojima: "Japan",
  Seoul: "South Korea",
  Copenhagen: "Denmark",
  Stockholm: "Sweden",
  Gothenburg: "Sweden",
  Oslo: "Norway",
  Helsinki: "Finland",
  Reykjavik: "Iceland",
  Antwerp: "Belgium",
  Brussels: "Belgium",
  Amsterdam: "Netherlands",
  Berlin: "Germany",
  Munich: "Germany",
  Hamburg: "Germany",
  Barcelona: "Spain",
  Madrid: "Spain",
  Lisbon: "Portugal",
  Porto: "Portugal",
  Vienna: "Austria",
  Zurich: "Switzerland",
  Geneva: "Switzerland",
  Warsaw: "Poland",
  Prague: "Czech Republic",
  Budapest: "Hungary",
  Athens: "Greece",
  Moscow: "Russia",
  Kyiv: "Ukraine",
  Kiev: "Ukraine",
  Tbilisi: "Georgia",
  Istanbul: "Turkey",
  "Tel Aviv": "Israel",
  Dubai: "United Arab Emirates",
  Shanghai: "China",
  Beijing: "China",
  "Hong Kong": "Hong Kong",
  Taipei: "Taiwan",
  Bangkok: "Thailand",
  Singapore: "Singapore",
  Sydney: "Australia",
  Melbourne: "Australia",
  Auckland: "New Zealand",
  Toronto: "Canada",
  Montreal: "Canada",
  Vancouver: "Canada",
  "Mexico City": "Mexico",
  "São Paulo": "Brazil",
  "Rio de Janeiro": "Brazil",
  "Buenos Aires": "Argentina",
  Lagos: "Nigeria",
  Accra: "Ghana",
  Johannesburg: "South Africa",
  "Cape Town": "South Africa",
  Nairobi: "Kenya",
}

// Country names and adjectives, each to the country name Rack stores.
const COUNTRIES: Record<string, string> = {
  "United States": "United States",
  America: "United States",
  American: "United States",
  "United Kingdom": "United Kingdom",
  Britain: "United Kingdom",
  British: "United Kingdom",
  England: "United Kingdom",
  Scotland: "United Kingdom",
  Scottish: "United Kingdom",
  Japan: "Japan",
  Japanese: "Japan",
  Italy: "Italy",
  Italian: "Italy",
  France: "France",
  French: "France",
  Parisian: "France",
  Belgium: "Belgium",
  Belgian: "Belgium",
  Denmark: "Denmark",
  Danish: "Denmark",
  Sweden: "Sweden",
  Swedish: "Sweden",
  Norway: "Norway",
  Norwegian: "Norway",
  Finland: "Finland",
  Finnish: "Finland",
  Iceland: "Iceland",
  Icelandic: "Iceland",
  Netherlands: "Netherlands",
  Dutch: "Netherlands",
  Germany: "Germany",
  German: "Germany",
  Spain: "Spain",
  Spanish: "Spain",
  Portugal: "Portugal",
  Portuguese: "Portugal",
  "South Korea": "South Korea",
  Korea: "South Korea",
  Korean: "South Korea",
  China: "China",
  Chinese: "China",
  Taiwan: "Taiwan",
  Taiwanese: "Taiwan",
  Australia: "Australia",
  Australian: "Australia",
  "New Zealand": "New Zealand",
  Canada: "Canada",
  Canadian: "Canada",
  Switzerland: "Switzerland",
  Swiss: "Switzerland",
  Austria: "Austria",
  Austrian: "Austria",
  Ireland: "Ireland",
  Irish: "Ireland",
  Ukraine: "Ukraine",
  Ukrainian: "Ukraine",
  Russia: "Russia",
  Russian: "Russia",
  Poland: "Poland",
  Polish: "Poland",
  Greece: "Greece",
  Greek: "Greece",
  Turkey: "Turkey",
  Turkish: "Turkey",
  Israel: "Israel",
  Israeli: "Israel",
  Brazil: "Brazil",
  Brazilian: "Brazil",
  Mexico: "Mexico",
  Mexican: "Mexico",
  Argentina: "Argentina",
  Argentinian: "Argentina",
  Nigeria: "Nigeria",
  Nigerian: "Nigeria",
  Ghana: "Ghana",
  Ghanaian: "Ghana",
  "South Africa": "South Africa",
  "South African": "South Africa",
  Lebanon: "Lebanon",
  Lebanese: "Lebanon",
  Thailand: "Thailand",
  Thai: "Thailand",
  UK: "United Kingdom",
  USA: "United States",
  California: "United States",
  Californian: "United States",
  Tuscany: "Italy",
  Tuscan: "Italy",
  Florentine: "Italy",
  Milanese: "Italy",
  Neapolitan: "Italy",
  Venetian: "Italy",
  Sicilian: "Italy",
  Bavarian: "Germany",
  Catalan: "Spain",
  Flemish: "Belgium",
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const byLength = (names: string[]) => names.toSorted((a, b) => b.length - a.length).map(escape)
const CITY_RE = new RegExp(`\\b(${byLength(Object.keys(CITIES)).join("|")})\\b`, "g")
const COUNTRY_RE = new RegExp(`\\b(${byLength(Object.keys(COUNTRIES)).join("|")})\\b`, "g")
const PLACE = new RegExp(`\\b(${byLength([...Object.keys(CITIES), ...Object.keys(COUNTRIES)]).join("|")})\\b`)

// The base: a city said to be the base ("X–based", "based in X") first, then the first city, then a country word.
function baseOf(text: string): DesignerProfile["base"] {
  const cities = [...text.matchAll(CITY_RE)]
  const said = cities.find((m) => {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 12), m.index)
    const after = text.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 7)
    return /^[-–—\s]?based/i.test(after) || /based (in|out of) $/i.test(before)
  })
  const city = (said ?? cities[0])?.[1] ?? null
  if (city) return { city, country: CITIES[city] ?? null }
  const country = [...text.matchAll(COUNTRY_RE)][0]?.[1]
  return { city: null, country: country ? (COUNTRIES[country] ?? null) : null }
}

// The founding year: a year in the same sentence as founded, established, launched, debuted or "set out".
function foundedOf(text: string, now = new Date().getFullYear()): number | null {
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    if (!/found|establish|launch|debut|set out|inaugurat|began|started|introduced/i.test(sentence)) continue
    // "was born in 1975" is a birth year; "Belgian-born" is not.
    if (/\b(was|were) born\b|\bborn in\b/i.test(sentence)) continue
    for (const m of sentence.matchAll(/\b(1[89]\d\d|20\d\d)\b/g)) {
      const year = Number(m[1])
      if (year >= 1850 && year <= now) return year
    }
  }
  return null
}

// A run of 2 to 4 capitalized words. \p{M} keeps accents written as a separate mark: "Klarén".
const NAME = String.raw`[A-ZÀ-Þ][\p{L}\p{M}'’-]+(?:\s+(?:de|da|di|del|van|von|der|le|la|du|y)?\s*[A-ZÀ-Þ][\p{L}\p{M}'’-]+){1,3}`
// A verb that may start a sentence: "Founded in Tokyo in 2001 by …".
const verbs = (list: string[]) => list.map((v) => `[${v.charAt(0).toUpperCase()}${v.charAt(0)}]${v.slice(1)}`).join("|")
// Up to four names in a row: "Cristopher Nying, Richardos Klarén, and Jockum Hallin".
const NAMES = String.raw`${NAME}(?:(?:\s*,\s*(?:and\s+)?|\s+(?:and|&)\s+)${NAME}){0,3}`
const ROLE_FIRST = new RegExp(
  String.raw`\b(co-founders?|founders?|designers?|creative directors?|couturiers?|tailors?)\s+(${NAMES})`,
  "gu",
)
const NAME_FIRST = new RegExp(
  String.raw`(${NAMES})\s+(?:co-)?(?:founded|established|launched|set out|started|created|debuted|introduced|began)\b`,
  "gu",
)
const BY = new RegExp(
  String.raw`\b(${verbs(["founded", "established", "launched", "created", "started", "began", "conceived", "helmed", "led", "run", "directed", "designed"])})\b[^.;]{0,60}?\bby\s+(?:(?:friends|brothers|sisters|siblings|partners|couple|duo|designers?|the)\s+)*(${NAMES})`,
  "gu",
)
const APPOSITIVE = new RegExp(
  String.raw`(${NAME}),\s+(?:[\p{L}-]+\s+){0,4}?(designer|founder|creative director)\b`,
  "gu",
)
const ONE_NAME = new RegExp(NAME, "gu")
// Words that start a capitalized run but are not part of a name, and words that mark a school or a company.
const LEAD =
  /^(The|This|These|Since|In|With|From|For|After|Before|Under|Its|His|Her|Their|Fashion|Long|Longtime|Born|Celebrated|Renowned|Acclaimed|Founded|Designer|Designers|Creative|Today|Now|Using|Following|While|Founder|Founders|Cofounder|Cofounders|Co-founder|Co-founders|Brothers|Sisters|Friends|Partners|Siblings|Couple|Duo|Artist|Artists)$/
const ORG =
  /\b(Studios?|Maison|Company|Co|Group|Label|House|Atelier|Club|Works|Industries|Collective|Academy|Institute|School|University|College|Saint|Central|Royal|Mode|Arts)\b/

// A name without leading words such as "Belgian-born" or "The", or null when what is left is not a person's name.
function cleanName(raw: string): string | null {
  const words = raw
    .replace(/['’]s$/, "")
    .replace(/[.,]$/, "")
    .trim()
    .split(/\s+/)
  while (
    words.length &&
    (LEAD.test(words[0] ?? "") || /-(born|based|bred)$/.test(words[0] ?? "") || COUNTRIES[words[0] ?? ""])
  )
    words.shift()
  const name = words.join(" ")
  // An all-caps run is a brand written in capitals ("OUR LEGACY"), not a person.
  if (words.length < 2 || ORG.test(name) || PLACE.test(name) || !/\p{Ll}/u.test(name)) return null
  return name
}

const roleOf = (word: string): Role =>
  /creative|helmed|led|run|directed/i.test(word)
    ? "creative director"
    : /design|couturier|tailor/i.test(word)
      ? "designer"
      : "founder"

// The people the text names as founder, designer or creative director. A namesake designer counts: Rick Owens.
function peopleOf(text: string): Person[] {
  const found = new Map<string, Role>()
  const add = (run: string | undefined, role: Role) => {
    for (const m of (run ?? "").matchAll(ONE_NAME)) {
      const name = cleanName(m[0])
      if (name && !found.has(name)) found.set(name, role)
    }
  }
  for (const m of text.matchAll(ROLE_FIRST)) add(m[2], roleOf(m[1] ?? ""))
  for (const m of text.matchAll(NAME_FIRST)) add(m[1], "founder")
  for (const m of text.matchAll(BY)) add(m[2], roleOf(m[1] ?? ""))
  for (const m of text.matchAll(APPOSITIVE)) add(m[1], roleOf(m[2] ?? ""))
  return [...found].map(([name, role]) => ({ name, role }))
}

// Capitalized words that do not start a sentence: names of people, places and companies. Keywords leave them out.
function properWords(text: string): Set<string> {
  const out = new Set<string>()
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const words = sentence.split(/\s+/).slice(1)
    for (const w of words) if (/^[A-ZÀ-Þ]/.test(w)) for (const t of tokens(w)) out.add(t)
  }
  return out
}

const themesOf = (text: string): string[] => THEMES.filter(([, re]) => re.test(text)).map(([theme]) => theme)

const STOP = new Set(
  `a about above across after again against all also an and any are around as at be because been before being below
  between both but by can could did do does each few for from further had has have having he her here hers him his
  how i if in into is it its itself just more most no nor not now of off on once only or other our out over own same
  she should so some such than that the their theirs them then there these they this those through to too under
  until up very was we were what when where which while who whom why will with would you your yet whose while
  brand brands label labels collection collections designer designers piece pieces season seasons line lines range
  offering offerings wardrobe wardrobes garment garments clothing apparel fashion menswear womenswear design designs
  designed style styles signature staples aesthetic aesthetics approach vision ethos house founded established
  launched based creative director new one two first well known renowned celebrated iconic distinct distinctive
  unique each every men women man woman ssense through throughout within features featuring feature made make makes
  making including include includes like often while into onto upon among amid become became since year years debut
  debuted set work works world always current eventually developed acquired true boast boasts blends blend initial
  produces produce consistently defines define forever lasting popular today continues continue offers offer brings
  bring combines combine creates create created presents present delivers deliver reflects reflect embodies embody
  explores explore draws drawing inspired inspiration inspirations pulls pull rendered showcasing showcase showcases
  known recognized latest quality whose went go goes going take takes taking made-to-order`.split(/\s+/),
)

// Lowercase words without accents. Hyphenated words stay whole: "five-pocket", "laid-back".
const tokens = (text: string): string[] =>
  (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/’/g, "'")
      .match(/[a-z][a-z'-]*[a-z]/g) ?? []
  ).map((t) => t.replace(/'s$/, ""))

// Words and two-word phrases, minus common words and the designer's own name. A phrase never spans a comma or a stop.
function terms(text: string, own: Set<string>): string[] {
  const keep = (w: string) => w.length > 2 && !STOP.has(w) && !own.has(w) && !(w.length > 4 && w.endsWith("ly"))
  return text.split(/[.,;:!?()]+/).flatMap((clause) => {
    const words = tokens(clause)
    return words.flatMap((w, i) => {
      if (!keep(w)) return []
      const next = words[i + 1]
      return next && keep(next) ? [w, `${w} ${next}`] : [w]
    })
  })
}

// Keywords by TF-IDF over all descriptions: terms frequent in this text and rare in the others.
function keywordsOf(docs: Map<string, string[]>, count = 10): Map<string, string[]> {
  const df = new Map<string, number>()
  for (const list of docs.values()) for (const t of new Set(list)) df.set(t, (df.get(t) ?? 0) + 1)
  const n = docs.size
  const out = new Map<string, string[]>()
  for (const [slug, list] of docs) {
    const tf = new Map<string, number>()
    for (const t of list) tf.set(t, (tf.get(t) ?? 0) + 1)
    const scored = [...tf]
      .filter(([t]) => (df.get(t) ?? 0) <= Math.max(2, 0.3 * n))
      .map(([t, c]) => [t, (c / list.length) * Math.log(n / (df.get(t) ?? 1)) * (t.includes(" ") ? 1.2 : 1)] as const)
      .toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    out.set(
      slug,
      scored.slice(0, count).map(([t]) => t),
    )
  }
  return out
}

type Source = {
  slug: string
  name: string
  about?: { heading: string; text: string } | null | undefined
  readAt?: string | undefined
}

// Builds every profile from the stored texts. Pure: the same texts give the same file, apart from builtAt.
function buildProfiles(sources: Source[], gender: "men" | "women"): DesignersFile {
  const docs = new Map<string, string[]>()
  const people = new Map<string, Person[]>()
  for (const s of sources) {
    const text = s.about?.text
    if (!text) continue
    const found = peopleOf(text)
    people.set(s.slug, found)
    const own = new Set([...tokens(s.name), ...found.flatMap((p) => tokens(p.name)), ...properWords(text)])
    docs.set(s.slug, terms(text, own))
  }
  const keywords = keywordsOf(docs)
  const designers: Record<string, DesignerProfile> = {}
  for (const s of sources.toSorted((a, b) => a.slug.localeCompare(b.slug))) {
    const text = s.about?.text ?? null
    designers[s.slug] = {
      slug: s.slug,
      name: s.name,
      heading: s.about?.heading ?? null,
      description: text,
      readAt: s.readAt ?? null,
      people: people.get(s.slug) ?? [],
      founded: text ? foundedOf(text) : null,
      base: text ? baseOf(text) : { city: null, country: null },
      themes: text ? themesOf(text) : [],
      keywords: keywords.get(s.slug) ?? [],
    }
  }
  return { version: 1, gender, builtAt: new Date().toISOString(), designers }
}

export { type DesignerProfile, type DesignersFile, THEMES, buildProfiles }
