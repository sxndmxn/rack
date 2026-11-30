// Readers that run inside the signed-in SSENSE tab (see cdp.ts). Each reader is self-contained,
// because it is sent to the page as source text, and it returns JSON text. They only read.

import { evaluate } from "./cdp.ts"

type SizeRow = { size: string; conversion: string; stock: number; m: Record<string, number> }

type Facts = {
  path: string
  error?: string
  sku?: string
  brand?: string | null
  name?: string | null
  category?: string | null
  origin?: string | null
  composition?: string | null
  summary?: string | null
  features?: string[]
  color?: string | null
  model?: string | null
  regular?: number | null
  images?: string[]
  sizes?: SizeRow[]
}

type Listing = { brand: string | null; name: string; sku: string; url: string; now: number }
type OrderItem = {
  brand: string
  name: string
  size: string
  sku: string
  price: number | null
  regular: number | null
  url?: string
}
type Recommended = { brand: string; slug: string; name: string }
type Order = { id: string; date: string | null; items: OrderItem[] }
type Designer = { name: string; slug: string }

// Designers for the slug or name a person types: the one with that slug or name, and the ones whose name contains it.
function designerMatches(designers: Designer[], name: string): { exact: Designer | undefined; partial: Designer[] } {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
  return {
    exact: designers.find((d) => d.slug === name || norm(d.name) === norm(name)),
    partial: designers.filter((d) => norm(d.name).includes(norm(name))),
  }
}

// The exact designer, else the first whose name contains the typed name ("Margiela").
function findDesigner(designers: Designer[], name: string): Designer | undefined {
  const { exact, partial } = designerMatches(designers, name)
  return exact ?? partial[0]
}

// Readers must not close over module scope, so each one repeats the helpers it needs.
async function inPage<T>(fn: (...args: never[]) => Promise<string>, ...args: unknown[]): Promise<T> {
  const value = await evaluate(`(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(", ")})`)
  if (typeof value !== "string") throw new Error(`Reader ${fn.name} returned ${typeof value}, expected JSON text`)
  return JSON.parse(value) as T
}

// The first three SKU digits look like year + half (262 = FW26, 271 = SS27). An inference, not an SSENSE label.
const season = (sku: string): string | null => {
  const half = sku[2]
  return half === "1" ? `SS${sku.slice(0, 2)}` : half === "2" ? `FW${sku.slice(0, 2)}` : null
}

const pathOf = (url: string): string =>
  ((url.split(/[?#]/)[0] ?? "").split("/product/").at(-1) ?? "").replace(/\/+$/, "")

// Facts from the server HTML of each product page: names, fabric, origin, images, per-size stock and measurements.
async function readFacts(paths: string[], gender: string): Promise<string> {
  const grab = (text: string, key: string): unknown => {
    const start = text.indexOf(key)
    if (start < 0) return null
    let from = start + key.length
    while (from < text.length && /\s/.test(text[from] ?? "")) from++
    const open = text[from]
    if (open !== "[" && open !== "{") return null
    const close = open === "[" ? "]" : "}"
    let depth = 0
    let inString = false
    for (let k = from; k < text.length; k++) {
      const c = text[k]
      if (inString) {
        if (c === "\\") k++
        else if (c === '"') inString = false
        continue
      }
      if (c === '"') inString = true
      else if (c === open) depth++
      else if (c === close && --depth === 0) return JSON.parse(text.slice(from, k + 1))
    }
    return null
  }
  const str = (text: string, re: RegExp): string | null => {
    const m = text.match(re)
    if (!m?.[1]) return null
    let value = m[1]
    try {
      value = JSON.parse(`"${value}"`) as string
    } catch {
      // Some text comes from HTML rather than a JSON string.
    }
    return value.replace(/&quot;/g, '"').replace(/&amp;/g, "&")
  }
  type Variant = {
    stock?: number
    size?: { name?: string; conversion?: string }
    measurements?: { metricName: string; cm: number }[]
  }

  async function facts(path: string) {
    const res = await fetch(`/en-us/${gender}/product/${path}`, {
      credentials: "include",
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return { path, error: `HTTP ${res.status}` }
    const html = await res.text()
    // Some pages put product JSON inside a JavaScript string. Decode exactly one string layer.
    const h = html.includes('\\"productCode\\":')
      ? html + "\n" + html.replace(/\\(?:["\\/bfnrt]|u[\da-fA-F]{4})/g, (escape) => JSON.parse(`"${escape}"`) as string)
      : html
    const sku = str(h, /"productCode":"([^"]+)"/)
    if (!sku) return { path, error: "no product data" }
    const slug = str(h, new RegExp(`${sku}_\\d+/([^"/]+)\\.jpg`))
    const shots = [...new Set([...h.matchAll(new RegExp(`${sku}_(\\d+)/`, "g"))].map((m) => Number(m[1])))]
    const description = str(h, /"descriptionByLanguage":\{"en":"((?:[^"\\]|\\.)*)"/) ?? ""
    const lines = description
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
    const variants = (grab(h, '"variants":') as Variant[] | null) ?? []
    const price =
      str(h, /"regularPrice":\{"full_price":\{"amount":\s*"?(\d+(?:\.\d+)?)/) ??
      str(h, /"fields":\{[^}]*?"price":\s*"?(\d+(?:\.\d+)?)/)
    return {
      path,
      sku,
      brand: str(h, /"newBrand":\{"name":\{"en":"([^"]+)"/),
      name: str(h, /"fields":\{"productName":"((?:[^"\\]|\\.)*)"/),
      category: str(h, /"newCategory":\{[^}]*?"seoKeyword":\{"en":"([^"]+)"/),
      origin: str(h, /"countryOrigin":\{"nameByLanguage":\{"en":"([^"]+)"/),
      composition: str(h, /"compositionByLanguage":\{"en":"((?:[^"\\]|\\.)*)"/),
      summary: lines.find((l) => !l.startsWith("·") && !l.startsWith("Supplier color")) ?? null,
      features: lines.filter((l) => l.startsWith("·")).map((l) => l.slice(1).trim()),
      color: lines.find((l) => l.startsWith("Supplier color"))?.replace(/^Supplier color:\s*/, "") ?? null,
      model: str(h, /(Model is [^<"]+? and wears size [^<".]+)/),
      // The full price. The server's "fields.price" is sometimes already the sale price.
      regular: price === null ? null : Number(price),
      images: slug
        ? shots
            .toSorted((a, b) => a - b)
            .map((n) => `https://img.ssensemedia.com/images/f_auto,c_limit,w_{w}/${sku}_${n}/${slug}.jpg`)
        : [],
      sizes: variants.map((v) => ({
        size: v.size?.name ?? "",
        conversion: v.size?.conversion ?? "",
        stock: v.stock ?? 0,
        // Women's tops say "bust" where men's say "chest": the same flat width, so both are chest.
        m: Object.fromEntries(
          (v.measurements ?? []).map((q) => [q.metricName.replace(/\s+/g, "_").replace(/^bust$/, "chest"), q.cm]),
        ),
      })),
    }
  }

  const queue = [...paths]
  const byPath: Record<string, unknown> = {}
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
        try {
          byPath[path] = await facts(path)
        } catch (error) {
          byPath[path] = { path, error: String(error) }
        }
      }
    }),
  )
  return JSON.stringify(byPath)
}

// The price shown to this account. The sale price only appears after the page renders, so each page loads in a hidden frame.
async function readShownPrices(paths: string[], gender: string): Promise<string> {
  const sleep = (ms: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    })
  const byPath: Record<string, { now: number; regular: number } | null> = {}
  for (const path of paths) {
    const frame = document.createElement("iframe")
    frame.style.cssText = "width:1200px;height:900px;position:fixed;left:-5000px;top:0"
    try {
      const loaded = await new Promise<boolean>((done) => {
        const finish = (ok: boolean) => {
          clearTimeout(timer)
          done(ok)
        }
        const timer = setTimeout(() => finish(false), 15_000)
        frame.addEventListener("load", () => finish(true), { once: true })
        frame.addEventListener("error", () => finish(false), { once: true })
        frame.src = `/en-us/${gender}/product/${path}`
        document.body.appendChild(frame)
      })
      if (loaded) await sleep(4500)
      const doc = loaded ? frame.contentDocument : null
      const amount = (el: Element | null | undefined) => {
        const value = el?.textContent?.match(/\d[\d,]*(?:\.\d+)?/)?.[0]
        return value ? Number(value.replace(/,/g, "")) : null
      }
      const now = amount(doc?.querySelector(".product-price__price:not(.product-price__sale)"))
      const regular = amount(doc?.querySelector(".product-price__sale-line"))
      byPath[path] = now === null ? null : { now, regular: regular ?? now }
    } catch {
      byPath[path] = null
    } finally {
      frame.remove()
    }
    await sleep(300)
  }
  return JSON.stringify(byPath)
}

// Designer listings: 120 product cards per page in ld+json. A card's price is the current (sale) price.
// A slug with no designer page in this department redirects to /en-us/<gender>, so a redirect counts as no page.
async function readListings(options: {
  slugs: string[]
  seasons: string[]
  skip: string
  pages: number
  gender: string
}): Promise<string> {
  const { slugs, seasons, skip, pages, gender } = options
  const sleep = (ms: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    })
  const skipRe = skip.trim() ? new RegExp(skip, "i") : null
  type Card = {
    name: string
    sku?: string
    brand?: { name?: string }
    offers?: { url?: string; price?: string | number }
  }
  const cards = (html: string): Card[] =>
    [
      ...html.matchAll(
        /<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@type":"Product".*?)<\/script>/g,
      ),
    ]
      .map((m) => {
        try {
          return JSON.parse(m[1] ?? "") as Card
        } catch {
          return null
        }
      })
      .filter((c): c is Card => c !== null)
  const perSlug: Record<string, number | string> = {}
  // SSENSE's text about each designer: it follows the page's h1 ("Name for Men"). Entities are decoded here.
  const about: Record<string, { heading: string; text: string } | null> = {}
  const decode = (html: string) => {
    const area = document.createElement("textarea")
    area.innerHTML = html
    return area.value.trim()
  }
  const items: { brand: string | null; name: string; sku: string; url: string; now: number; slug: string }[] = []
  for (const slug of slugs) {
    perSlug[slug] = 0
    for (let page = 1; page <= pages; page++) {
      try {
        const res = await fetch(`/en-us/${gender}/designers/${slug}${page > 1 ? `?page=${page}` : ""}`, {
          credentials: "include",
          signal: AbortSignal.timeout(20_000),
        })
        if (!res.ok || !res.url.includes(`/designers/${slug}`)) {
          perSlug[slug] = res.ok ? "no designer page" : `HTTP ${res.status}`
          break
        }
        const html = await res.text()
        if (page === 1) {
          const m = html.match(/<h1[^>]*>([^<]*)<\/h1><span[^>]*>([^<]*)<\/span>/)
          about[slug] = m?.[2] ? { heading: decode(m[1] ?? ""), text: decode(m[2]) } : null
        }
        const all = cards(html)
        const hits = seasons.length ? all.filter((p) => seasons.some((s) => (p.sku ?? "").startsWith(s))) : all
        for (const p of hits) {
          if (skipRe?.test(p.name) || !p.sku || !p.offers?.url) continue
          if (p.offers.price == null || p.offers.price === "") continue
          const now = Number(p.offers.price)
          if (!Number.isFinite(now)) continue
          items.push({
            brand: p.brand?.name ?? null,
            name: p.name,
            sku: p.sku,
            url: p.offers.url,
            now,
            slug,
          })
          perSlug[slug] = (perSlug[slug] as number) + 1
        }
        if (all.length < 120) break
      } catch (error) {
        perSlug[slug] = String(error)
        break
      } finally {
        await sleep(300)
      }
    }
  }
  const seen = new Set<string>()
  return JSON.stringify({ perSlug, about, items: items.filter((i) => !seen.has(i.sku) && seen.add(i.sku)) })
}

// Every designer SSENSE lists in this department, from the designers index.
async function readDesigners(gender: string): Promise<string> {
  const res = await fetch(`/en-us/${gender}/designers`, { credentials: "include", signal: AbortSignal.timeout(20_000) })
  const html = await res.text()
  const doc = new DOMParser().parseFromString(html, "text/html")
  const seen = new Set<string>()
  const designers: { name: string; slug: string }[] = []
  for (const a of doc.querySelectorAll<HTMLAnchorElement>(`a[href*="/${gender}/designers/"]`)) {
    const slug = a.getAttribute("href")?.match(new RegExp(`/${gender}/designers/([a-z0-9-]+)/?$`))?.[1]
    const name = a.textContent?.replace(/\s+/g, " ").trim()
    if (slug && name && !seen.has(slug)) {
      seen.add(slug)
      designers.push({ name, slug })
    }
  }
  return JSON.stringify({ status: res.status, designers })
}

// The wishlist page as text, one line per visible text block.
async function readWishlist(): Promise<string> {
  const res = await fetch("/en-us/account/wishlist", { credentials: "include", signal: AbortSignal.timeout(20_000) })
  const doc = new DOMParser().parseFromString(await res.text(), "text/html")
  doc.querySelectorAll("script,style,noscript,header,footer,nav").forEach((e) => e.remove())
  const root = doc.querySelector("main") ?? doc.body
  const text = (root.innerText || root.textContent || "").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n")
  return JSON.stringify({ status: res.status, url: res.url, text })
}

// Order history and returns, read through the pages' data-test attributes. Only product fields are kept:
// order pages also show the address and phone number.
async function readOrders(): Promise<string> {
  const sleep = (ms: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    })
  const page = async (url: string) => {
    const res = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(20_000) })
    const html = await res.text()
    if (!res.ok) throw new Error(`Could not read the order page (HTTP ${res.status}).`)
    return { url: res.url, html, doc: new DOMParser().parseFromString(html, "text/html") }
  }
  const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim()
  const money = (el: Element | null) => {
    const t = text(el)
    return /^\$[\d,.]+$/.test(t) ? Number(t.replace(/[$,]/g, "")) : null
  }
  // The list shows 10 orders per page (?page=N); stop at the first page with nothing new.
  const ids: string[] = []
  for (let n = 1; n <= 50; n++) {
    const list = await page(`/en-us/account/order-history${n > 1 ? `?page=${n}` : ""}`)
    if (!list.url.includes("/account/")) return JSON.stringify({ error: `Not signed in (${list.url})` })
    const fresh = [
      ...new Set([...list.html.matchAll(/orderConfirmationIdValue(\d{8,})/g)].map((m) => m[1] ?? "")),
    ].filter((id) => id && !ids.includes(id))
    if (!fresh.length) break
    ids.push(...fresh)
    await sleep(250)
  }
  const orders = []
  for (const id of ids) {
    const { doc } = await page(`/en-us/account/order-history/${id}`)
    const date = text(doc.querySelector('[data-test="orderDetailsOrderPlacedDate"]')) || null
    const items = [...doc.querySelectorAll('[data-test="orderDetailsProductSkuLink"]')].map((skuLink) => {
      let box: Element | null = null
      for (
        let parent = skuLink.parentElement;
        parent && !parent.matches("main,body,html");
        parent = parent.parentElement
      ) {
        if (parent.querySelectorAll('[data-test="orderDetailsProductSkuLink"]').length !== 1) break
        if (parent.querySelector('[data-test="orderDetailsProductDescription"]')) {
          box = parent
          if (parent.querySelector('[data-test="orderDetailsProductBrandnameLink"]')) break
        }
      }
      const sku = text(skuLink).replace(/^sku:\s*/i, "")
      return {
        brand: text(box?.querySelector('[data-test="orderDetailsProductBrandnameLink"]')),
        name: text(box?.querySelector('[data-test="orderDetailsProductDescription"]')),
        size: text(box?.querySelector('[data-test="orderDetailsProductSizeValue"]')),
        sku,
        // SSENSE labels the price paid "FormerPrice" and the full price "CurrentPrice".
        price: money(doc.querySelector(`[data-test="orderDetails${sku}FormerPrice"]`)),
        regular: money(doc.querySelector(`[data-test="orderDetails${sku}CurrentPrice"]`)),
        url: box?.querySelector('a[href*="/product/"]')?.getAttribute("href") ?? undefined,
      }
    })
    orders.push({ id, date, items })
    await sleep(250)
  }
  const ras: string[] = []
  for (let n = 1; n <= 50; n++) {
    const returns = await page(`/en-us/account/order-history?tab=returns${n > 1 ? `&page=${n}` : ""}`)
    const fresh = [...new Set([...returns.html.matchAll(/RA\d{6,}/g)].map((m) => m[0]))].filter(
      (ra) => !ras.includes(ra),
    )
    if (!fresh.length) break
    ras.push(...fresh)
    await sleep(250)
  }
  const returned: string[] = []
  for (const ra of ras) {
    const { html } = await page(`/en-us/account/order-history/return-details/${ra}`)
    returned.push(...[...html.matchAll(/\b\d{6}[MF]\d{6,}\b/g)].map((m) => m[0]))
    await sleep(250)
  }
  return JSON.stringify({ orders, returned: [...new Set(returned)] })
}

// SSENSE's "You may also like" for each product id, from the API the product page itself calls.
// It answers for older products too, whose pages no longer load.
async function readRecommendations(ids: string[], gender: string): Promise<string> {
  const sleep = (ms: number) =>
    new Promise((resolve) => {
      setTimeout(resolve, ms)
    })
  type Product = { brandName?: string; brandSeoKeyword?: string; name?: string }
  const byId: Record<string, { brand: string; slug: string; name: string }[]> = {}
  for (const id of ids) {
    try {
      const res = await fetch(
        `/api/product-widgets?type=you-may-also-like&productId=${id}&locale=en-us&gender=${gender}`,
        { credentials: "include", signal: AbortSignal.timeout(20_000) },
      )
      const data = (await res.json()) as { products?: Product[] }
      byId[id] = (data.products ?? [])
        .filter((p) => p.brandSeoKeyword)
        .map((p) => ({ brand: p.brandName ?? "", slug: p.brandSeoKeyword ?? "", name: p.name ?? "" }))
    } catch {
      byId[id] = []
    }
    await sleep(200)
  }
  return JSON.stringify(byId)
}

export {
  type SizeRow,
  type Facts,
  type Listing,
  type Recommended,
  type Order,
  type Designer,
  designerMatches,
  findDesigner,
  inPage,
  season,
  pathOf,
  readFacts,
  readShownPrices,
  readListings,
  readDesigners,
  readWishlist,
  readOrders,
  readRecommendations,
}
