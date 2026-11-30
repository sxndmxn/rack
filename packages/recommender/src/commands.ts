// The live commands: wishlist, brands, scan, rank. Each reads SSENSE through the signed-in Chromium (read only).

import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { colorFamily, colorsOf, KINDS, kind } from "./classify.ts"
import { readCatalog } from "./catalog/notes.ts"
import { brandKey } from "./catalog/piece.ts"
import { bestFit, elasticWaist } from "./fit.ts"
import { blocker, loadProfile, root, type Gender } from "./profile.ts"
import { bestTheme, chartFit, themesOf } from "./chart.ts"
import { buildProfiles, type DesignersFile } from "./designers.ts"
import {
  type BrandInput,
  brandWeights,
  rankWeights,
  add,
  cosine,
  type FeatureSource,
  scoreBrands,
  storyVector,
  type Vector,
  vector,
} from "./score.ts"
import {
  type Designer,
  type Facts,
  inPage,
  type Listing,
  pathOf,
  type Recommended,
  readDesigners,
  readFacts,
  readListings,
  readRecommendations,
  readWishlist,
  season,
} from "./ssense.ts"
import { load, save } from "./json.ts"
import { print, printError } from "./out.ts"

const DATA = resolve(root, "packages/recommender/data")
const PUBLIC = resolve(root, "apps/rack/public/data")

const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)

const count = (values: string[]) =>
  Object.entries(
    values.reduce<Record<string, number>>((acc, v) => {
      acc[v] = (acc[v] ?? 0) + 1
      return acc
    }, {}),
  )
    .toSorted((a, b) => b[1] - a[1])
    .map(([v, n]) => `${v} ${n}`)
    .join(", ")

type WishRow = { brand: string; name: string; size: string; prices: string[]; status: string }

async function wishlist() {
  const page = await inPage<{ status: number; url: string; text: string }>(readWishlist)
  if (page.status !== 200 || !page.url.includes("/account/wishlist")) {
    throw new Error(
      `The wishlist did not load (HTTP ${page.status}, ${page.url}). Sign in to SSENSE in the debug Chromium.`,
    )
  }
  // Each saved item reads: brand, name, "Size X", then prices and a stock line.
  const lines = page.text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
  const seen = new Set<string>()
  const rows: WishRow[] = []
  lines.forEach((line, i) => {
    if (!line.startsWith("Size ") || i < 2) return
    const after = lines.slice(i + 1, i + 6)
    const end = after.findIndex((l) => l.startsWith("Size "))
    const block = end < 0 ? after : after.slice(0, end)
    const row = {
      brand: lines[i - 2] ?? "",
      name: lines[i - 1] ?? "",
      size: line.slice(5),
      prices: block.filter((l) => /^\$[\d,]+$/.test(l)),
      status: block.filter((l) => /stock|remaining|Add to Bag/.test(l)).join(" "),
    }
    const key = `${row.brand}|${row.name}|${row.size}`
    if (!seen.has(key)) {
      seen.add(key)
      rows.push(row)
    }
  })
  save(resolve(DATA, "wishlist.json"), rows)
  const clothes = rows.filter(
    (r) => kind(r.name) !== "accessory" && !/coffee|espresso|mug|cutlery|rug|towel|bath|serum/i.test(r.name),
  )
  print(`${rows.length} saved lines, ${clothes.length} clothing and shoes → data/wishlist.json`)
  print(`Kinds: ${count(clothes.map((r) => kind(r.name)))}`)
  print(`Colors: ${count(clothes.map((r) => colorFamily(r.name) ?? "other"))}`)
  print(`Brands: ${count(clothes.map((r) => r.brand))}`)
  for (const k of KINDS) {
    const sizes = clothes.filter((r) => kind(r.name) === k).map((r) => r.size)
    if (sizes.length) print(`Sizes, ${k}: ${count(sizes)}`)
  }
}

// What SSENSE writes about a designer, under the name on its page. null: the page has no text.
type About = { heading: string; text: string } | null

type Cache = {
  gender: Gender
  designers: Record<
    string,
    { name: string; firstSeen: string; scannedAt?: string; listings: FeatureSource[]; about?: About }
  >
}

// Your wardrobe (and, at half weight, your wishlist) as feature shares.
function wardrobeVector() {
  const profile = loadProfile()
  const pieces = readCatalog(profile.vault)
    .map((e) => e.piece)
    .filter((p) => p.status !== "returned" && p.status !== "sold")
  const owned = vector(
    pieces.map((p) => ({
      name: `${p.color ?? ""} ${p.name}`,
      price: p.regular ?? p.price,
      fabric: p.fabric,
      origin: p.origin,
    })),
  )
  const wish = load<WishRow[]>(resolve(DATA, "wishlist.json")) ?? []
  const saved = vector(
    wish.map((w) => ({ name: w.name, price: Number((w.prices[0] ?? "").replace(/[$,]/g, "")) || undefined })),
    0.5,
  )
  return { profile, pieces, v: wish.length ? add(owned, saved) : owned }
}

async function brands() {
  const refresh = process.argv.includes("--refresh")
  const { profile, pieces, v } = wardrobeVector()
  if (!pieces.length) throw new Error("The catalog is empty. Run: just rack catalog import all --write")
  const cacheFile = resolve(DATA, "brands-cache.json")
  const previous = load<Cache>(cacheFile)
  const cache: Cache = previous?.gender === profile.gender ? previous : { gender: profile.gender, designers: {} }
  const firstRun = !Object.keys(cache.designers).length

  const index = await inPage<{ status: number; designers: Designer[] }>(readDesigners, profile.gender)
  if (index.status !== 200 || !index.designers.length)
    throw new Error(`Could not read the designers index (HTTP ${index.status}, ${index.designers.length} designers).`)
  const current = new Set(index.designers.map((d) => d.slug))
  for (const slug of Object.keys(cache.designers)) if (!current.has(slug)) delete cache.designers[slug]
  const added: string[] = []
  for (const d of index.designers) {
    const existing = cache.designers[d.slug]
    if (existing) {
      existing.name = d.name
      continue
    }
    // On the first run nothing counts as new: every designer is just being seen for the first time.
    cache.designers[d.slug] = { name: d.name, firstSeen: firstRun ? "2000-01-01" : today(), listings: [] }
    if (!firstRun) added.push(d.name)
  }
  const stale = index.designers
    .map((d) => d.slug)
    .filter((slug) => refresh || (cache.designers[slug]?.scannedAt ?? "") < daysAgo(7))
  if (stale.length) {
    printError(`Reading listings for ${stale.length} designers (about ${Math.ceil((stale.length * 0.8) / 60)} min)…`)
    // In batches, saved as it goes: a stopped run resumes where it left off.
    for (let i = 0; i < stale.length; i += 40) {
      const batch = stale.slice(i, i + 40)
      const { items, about, perSlug } = await inPage<{
        items: (Listing & { slug: string })[]
        about: Record<string, About>
        perSlug: Record<string, number | string>
      }>(readListings, {
        slugs: batch,
        seasons: [],
        skip: profile.skip,
        pages: 1,
        gender: profile.gender,
      })
      for (const slug of batch) {
        const entry = cache.designers[slug]
        if (typeof perSlug[slug] !== "number") {
          printError(`  ${slug}: ${perSlug[slug] ?? "no response"}. Kept previous listings.`)
          continue
        }
        if (!entry) continue
        entry.listings = items.filter((it) => it.slug === slug).map((it) => ({ name: it.name, price: it.now }))
        if (slug in about) entry.about = about[slug] ?? null
        entry.scannedAt = today()
      }
      save(cacheFile, cache)
      printError(`  ${Math.min(i + 40, stale.length)}/${stale.length} designers`)
    }
  }

  if (!stale.length) save(cacheFile, cache)
  const blocked = blocker(profile)
  // Every designer is scored, blocked ones too, so a block never moves other brands' scores. Blocked ones are kept
  // apart in brands.json, and unblocking puts them back at once.
  const brandsIn: BrandInput[] = Object.entries(cache.designers).map(([slug, d]) => ({
    name: d.name,
    slug,
    listings: d.listings,
    firstSeen: d.firstSeen,
  }))
  const ownedKeys = new Set(pieces.map((p) => brandKey(p.brand)))
  const owned = new Set(brandsIn.filter((b) => ownedKeys.has(brandKey(b.name))).map((b) => b.slug))

  // Designer profiles from what SSENSE writes about each designer, and your taste in them: the designers you own and
  // always scan, and at half weight the ones on your wishlist.
  const designers = buildProfiles(
    Object.entries(cache.designers).map(([slug, d]) => ({ slug, name: d.name, about: d.about, readAt: d.scannedAt })),
    profile.gender,
  )
  save(resolve(DATA, "designers.json"), designers)
  const vectors = new Map(
    Object.values(designers.designers).map((d) => [d.slug, storyVector(d.themes, d.keywords)] as const),
  )
  const wished = new Set((load<WishRow[]>(resolve(DATA, "wishlist.json")) ?? []).map((w) => brandKey(w.brand)))
  const liked = new Set([...owned, ...profile.brands.include])
  const taste: Vector = new Map()
  for (const b of brandsIn) {
    const weight = liked.has(b.slug) ? 1 : wished.has(brandKey(b.name)) ? 0.5 : 0
    if (weight) for (const [f, x] of vectors.get(b.slug) ?? []) taste.set(f, (taste.get(f) ?? 0) + weight * x)
  }
  // Co-recommendation: how often SSENSE recommends a brand next to pieces you own, not counting the piece's own brand.
  const ids = pieces.flatMap((p) => {
    const id = p.url?.match(/ssense\.com\/.*\/product\/.*\/(\d+)\/?$/)?.[1]
    return id ? [{ id, brand: brandKey(p.brand) }] : []
  })
  let corec: Map<string, number> | null = null
  if (ids.length) {
    printError(`Reading SSENSE recommendations for ${ids.length} pieces you own…`)
    const recs = await inPage<Record<string, Recommended[]>>(
      readRecommendations,
      ids.map((i) => i.id),
      profile.gender,
    )
    corec = new Map()
    for (const { id, brand } of ids) {
      for (const r of recs[id] ?? []) if (brandKey(r.brand) !== brand) corec.set(r.slug, (corec.get(r.slug) ?? 0) + 1)
    }
    if (!corec.size) corec = null
  }
  const scores = scoreBrands({
    wardrobe: v,
    brands: brandsIn,
    owned,
    corec,
    weights: profile.weights,
    newSince: daysAgo(30),
    story: profile.weights.story ? { vectors, taste } : null,
  })
  const out = {
    builtAt: new Date().toISOString(),
    gender: profile.gender,
    attributeOnly: corec === null,
    weights: brandWeights(profile.weights, corec !== null, Boolean(profile.weights.story)),
    brands: scores.filter((s) => !blocked.designer(s.slug)),
    blocked: scores.filter((s) => blocked.designer(s.slug)),
  }
  save(resolve(DATA, "brands.json"), out)
  save(resolve(PUBLIC, "brands.json"), out)
  print(`Scored ${scores.length} designers → data/brands.json and Rack's Brands view.\n`)
  for (const [i, s] of out.brands.slice(0, 30).entries()) {
    print(
      `${String(i + 1).padStart(2)}. ${Math.round(s.score * 100)} ${s.owned ? "owned" : s.isNew ? "NEW  " : "     "} ${s.name} — ${s.reasons.join(" · ")}`,
    )
  }
  if (added.length) print(`\nNew on SSENSE since the last run: ${added.join(", ")}`)
}

type Candidate = Listing & {
  slug: string
  path: string
  season: string | null
  regular: number
  category: string | null
  origin?: string | null
  composition?: string | null
  color?: string | null
  sizes: Facts["sizes"]
  summary?: string | null
  features?: string[]
  error?: string
}

async function scan() {
  const profile = loadProfile()
  const blocked = blocker(profile)
  const scored = load<{ brands: { slug: string; owned: boolean }[] }>(resolve(DATA, "brands.json"))
  const top = (scored?.brands ?? [])
    .filter((b) => !b.owned && !blocked.designer(b.slug))
    .slice(0, 10)
    .map((b) => b.slug)
  const asked = process.argv.slice(3)
  const slugs = (asked.length ? asked : [...new Set([...profile.brands.include, ...top])]).filter(
    (slug) => !blocked.designer(slug),
  )
  printError(`Listing ${slugs.length} brands for seasons ${profile.seasons.join(", ")}…`)
  const perSlug: Record<string, number | string> = {}
  const items: (Listing & { slug: string })[] = []
  for (let i = 0; i < slugs.length; i += 10) {
    const part = await inPage<{ perSlug: Record<string, number | string>; items: (Listing & { slug: string })[] }>(
      readListings,
      {
        slugs: slugs.slice(i, i + 10),
        seasons: profile.seasons,
        skip: profile.skip,
        pages: 8,
        gender: profile.gender,
      },
    )
    Object.assign(perSlug, part.perSlug)
    items.push(...part.items)
    printError(`  ${Math.min(i + 10, slugs.length)}/${slugs.length} brands`)
  }
  for (const [slug, n] of Object.entries(perSlug)) if (typeof n === "string" || n === 0) printError(`  ${slug}: ${n}`)
  printError(`Reading sizes and measurements for ${items.length} pieces…`)
  const facts: Record<string, Facts> = {}
  const paths = items.map((i) => pathOf(i.url))
  for (let i = 0; i < paths.length; i += 100) {
    Object.assign(facts, await inPage<Record<string, Facts>>(readFacts, paths.slice(i, i + 100), profile.gender))
    printError(`  ${Math.min(i + 100, paths.length)}/${paths.length} pieces`)
  }
  const candidates: Candidate[] = items.map((item) => {
    const f = facts[pathOf(item.url)]
    return {
      ...item,
      path: pathOf(item.url),
      season: season(item.sku),
      regular: f?.regular ?? item.now,
      category: f?.category ?? null,
      origin: f?.origin ?? null,
      composition: f?.composition ?? null,
      color: f?.color ?? null,
      sizes: f?.sizes ?? [],
      summary: f?.summary ?? null,
      features: f?.features ?? [],
      ...(f?.error ? { error: f.error } : {}),
    }
  })
  save(resolve(DATA, "candidates.json"), { checkedAt: new Date().toISOString(), candidates })
  printError(`Wrote ${candidates.length} candidates to data/candidates.json. Next: just rack rank`)
}

// Ranks the scan for you: only pieces in a size that fits (or matches your size label), ordered by how much you are
// likely to want them: 50 % brand score, 30 % how close the piece is to your wardrobe, 20 % discount.
// Pieces you own and pieces the block list removes drop out first.
function ranked(all: boolean) {
  const data = load<{ checkedAt: string; candidates: Candidate[] }>(resolve(DATA, "candidates.json"))
  if (!data) throw new Error("No data/candidates.json yet. Run: just rack scan")
  const { profile, pieces, v } = wardrobeVector()
  const blocked = blocker(profile)
  // An order SKU is the 13-character product code plus two size digits.
  const ownedCodes = new Set(pieces.flatMap((p) => (p.sku ? [p.sku.slice(0, 13)] : [])))
  const scored = load<{ brands: { slug: string; score: number }[] }>(resolve(DATA, "brands.json"))
  const brandScore = new Map((scored?.brands ?? []).map((b) => [b.slug, b.score]))
  // Birth-chart mode: with placements in profile.json, how well a piece fits them is 15 % of its rank.
  const themes = themesOf(profile.chart ?? {})
  const weights = rankWeights(themes.length > 0)
  const designers = themes.length ? load<DesignersFile>(resolve(DATA, "designers.json"))?.designers : undefined
  const facts = (c: Candidate) => ({
    name: c.name,
    color: c.color ?? null,
    composition: c.composition ?? null,
    ...(designers ? { designerThemes: designers[c.slug]?.themes ?? [] } : {}),
  })
  const open = data.candidates.filter((c) => !c.error && !ownedCodes.has(c.sku))
  const kept = open.filter(
    (c) => !blocked.designer(c.slug) && !blocked.origin(c.origin) && !blocked.color(colorsOf(c.color ?? c.name)),
  )
  const rows = kept
    .map((c) => {
      const k = kind(c.name)
      const fit = bestFit(c.sizes ?? [], k, profile, {
        elastic: elasticWaist(c),
      })
      const off = c.regular > c.now ? Math.round((1 - c.now / c.regular) * 100) : 0
      const likeYours = cosine(
        v,
        vector([{ name: `${c.color ?? ""} ${c.name}`, price: c.regular, fabric: c.composition, origin: c.origin }]),
      )
      // A size matched only by its label is less certain than one matched by measurements.
      const sure = fit.basis === "label" ? 0.85 : 1
      const brand = brandScore.get(c.slug) ?? 0.3
      const fits = themes.length ? chartFit(themes, facts(c)) : 0
      const want =
        sure *
        (weights.brand * brand + weights.wardrobe * likeYours + weights.discount * (off / 100) + weights.chart * fits)
      const badge = themes.length ? bestTheme(themes, facts(c)) : null
      return { ...c, kind: k, fit, off, want, badge }
    })
    .filter(
      (r) =>
        r.fit.size && (r.fit.verdict === "fits" || r.fit.verdict === "no data" || (all && r.fit.verdict === "check")),
    )
  if (themes.length || existsSync(resolve(PUBLIC, "chart.json")))
    save(resolve(PUBLIC, "chart.json"), { chart: profile.chart ?? {}, themes })
  return {
    checkedAt: data.checkedAt,
    weights,
    profile,
    rows,
    removed: open.length - kept.length,
    noOrigin: kept.filter((c) => !c.origin).length,
  }
}

// Rack's For you view: the top 12 per kind, whatever filters a rank run prints with.
function saveForYou({ checkedAt, weights, rows }: ReturnType<typeof ranked>): number {
  const sure = rows.filter((r) => r.fit.verdict !== "check")
  const forYou = KINDS.flatMap((k) =>
    sure
      .filter((r) => r.kind === k)
      .toSorted((a, b) => b.want - a.want)
      .slice(0, 12)
      .map((r) => ({
        brand: r.brand,
        name: r.name,
        kind: r.kind,
        season: r.season,
        now: r.now,
        regular: r.regular,
        size: r.fit.size,
        verdict: r.fit.verdict,
        note: r.fit.note ?? null,
        origin: r.origin ?? null,
        composition: r.composition ?? null,
        color: r.color ?? null,
        ...(r.badge ? { chart: { placement: r.badge.placement, words: r.badge.words } } : {}),
        url: r.url,
        // SSENSE's image server keys photos by product code, which is the listing SKU.
        image: `https://img.ssensemedia.com/images/f_auto,c_limit,w_480/${r.sku}_1/photo.jpg`,
      })),
  )
  save(resolve(PUBLIC, "foryou.json"), { checkedAt, weights, items: forYou })
  return forYou.length
}

function rank() {
  const all = process.argv.includes("--all")
  const [only, brand] = process.argv.slice(3).filter((a) => !a.startsWith("--"))
  if (only && !KINDS.includes(only as (typeof KINDS)[number]))
    throw new Error(`Unknown kind "${only}". Use one of: ${KINDS.join(", ")}`)
  const brandRe = brand ? new RegExp(brand, "i") : null
  const result = ranked(all)
  const { checkedAt, profile, rows, removed, noOrigin } = result
  const written = saveForYou(result)

  // The kind and brand arguments narrow what this run prints, never what For you shows.
  const shownRows = rows.filter((r) => (!only || r.kind === only) && (!brandRe || brandRe.test(r.brand ?? "")))
  print(
    `Checked ${checkedAt}. ${shownRows.length} pieces in a size that fits you${all ? " (with pieces to check)" : ""}.`,
  )
  if (Object.values(profile.block).some((list) => list.length)) print(blockLine(profile.block, removed, noOrigin))
  const placed = Object.entries(profile.chart ?? {})
  if (placed.length)
    print(`Chart: ${placed.map(([p, sign]) => `${p} ${sign}`).join(", ")}. Fit to it is 15 % of each rank.`)
  print(`Wrote the top ${written} to Rack's For you view.`)
  for (const k of KINDS) {
    const group = shownRows.filter((r) => r.kind === k).toSorted((a, b) => b.want - a.want)
    if (!group.length) continue
    const shown = all ? group : group.slice(0, 12)
    print(`\n${k.toUpperCase()} (${shown.length} of ${group.length})`)
    for (const r of shown) {
      const price = r.off ? `$${r.now} (-${r.off}% of $${r.regular})` : `$${r.now}`
      print(`  ${r.brand} | ${r.name} | ${r.season ?? "?"} | ${price} | ${r.fit.size} (${r.fit.verdict}) | ${r.path}`)
      if (r.fit.note) print(`      ${r.fit.note}`)
    }
  }
  print(
    `\n${all ? "" : "Top 12 per kind; --all shows every piece, including ones to check. "}Add the ones you want to apps/rack/picks.json, then run: just pull`,
  )
}

// One line on what the block list did. A piece with no origin listed is kept, so it is counted when origins are blocked.
function blockLine(block: { origins: string[] }, removed: number, noOrigin: number): string {
  const unknown = block.origins.length && noOrigin ? ` ${noOrigin} pieces list no origin and stay in.` : ""
  return `The block list removed ${removed} pieces.${unknown}`
}

export { DATA, PUBLIC, load, save, wishlist, brands, scan, ranked, saveForYou, blockLine, rank }
