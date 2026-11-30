// Reads the reading list note in the Obsidian vault, looks each book up in Open Library,
// saves a cover for each book in public/covers/, and writes src/data/books.json for Shelf.
// Run: just shelf-lookup [path/to/note.md]
//
// Open Library tells us whether a book has an ISBN and whether a copy is free to read online.
// It does not tell us whether a store has stock, so Shelf shows store links, not stock.

import { access, copyFile, mkdir, readFile, writeFile } from "node:fs/promises"
import { basename, dirname, extname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { Book, Ebook, Post, Shelf } from "../src/types.ts"

const outPath = new URL("../src/data/books.json", import.meta.url)
const coversDir = new URL("../public/covers/", import.meta.url)

// A generic client name: Open Library asks scripts to identify themselves.
const HEADERS = { "User-Agent": "micro-shelf/0.1 (personal reading list script)" }
const FIELDS =
  "key,title,author_name,first_publish_year,edition_count,isbn,ebook_access,ia,cover_i,editions,editions.cover_i"

type Doc = {
  key: string
  title: string
  author_name?: string[]
  first_publish_year?: number
  edition_count?: number
  isbn?: string[]
  ebook_access?: string
  ia?: string[]
  cover_i?: number
  // The edition that best matches the search, which can have a cover when the work has none.
  editions?: { docs?: { cover_i?: number }[] }
}

const coverOf = (doc: Doc) => doc.cover_i ?? doc.editions?.docs?.[0]?.cover_i

// Table rows under a "## Heading", up to the next "## " heading. Each row is a list of trimmed cells.
function tableRows(markdown: string, heading: string): string[][] {
  const lines = markdown.split(/\r?\n/).map((line) => line.trim())
  const start = lines.findIndex((line) => line === `## ${heading}`)
  if (start < 0) throw new Error(`The reading note has no "## ${heading}" section.`)
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((line) => /^#{1,2}\s/.test(line))
  return rest
    .slice(0, end < 0 ? undefined : end)
    .filter((line) => line.startsWith("|"))
    .slice(1)
    .map((line) =>
      line
        .replace(/^\||\|$/g, "")
        .split(/(?<!\\)\|/)
        .map((cell) => cell.trim().replace(/\\\|/g, "|")),
    )
    .filter((cells) => !cells.every((cell) => /^:?-+:?$/.test(cell)))
}

function parsePosts(markdown: string): Post[] {
  return tableRows(markdown, "Posts").map(([n = "", link = "", text = ""]) => {
    const match = /^\[(.+)\]\((.+)\)$/.exec(link)
    if (!match?.[1] || !match[2]) throw new Error(`Post ${n}: no link in "${link}"`)
    return { n: Number(n), name: match[1], url: match[2], text }
  })
}

// "Cover does not show it" and 'Cover shows only "MNM-DR"' mean no author.
// "(not on the cover)" and similar notes are dropped from the name.
function cleanAuthor(cell: string): string | null {
  if (cell.startsWith("Cover ")) return null
  return cell.replace(/\s*\(.*\)$/, "")
}

// The first person named: "Peter Thiel, Blake Masters" and "Julius Evola and the UR Group" give the first.
const firstAuthor = (author: string) => author.split(/,| and /)[0]?.trim() ?? author

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

// The main title, folded: no subtitle, no volume, no leading article, no punctuation.
const titleKey = (title: string) =>
  fold(title.split(":")[0] ?? title)
    .replace(/,\s*vol\.?\s*\d+$/, "")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

// The family name, folded: "C. G. Jung" and "C.G. Jung" both give "jung"; "Jr." is skipped.
// Open Library sometimes writes the family name first: "Walsh, Bill" gives "walsh".
const surname = (name: string) =>
  fold(/^[^,]+,\s*[^,]+$/.test(name) ? (name.split(",")[0] ?? name) : name)
    .replace(/[^a-z\s-]/g, " ")
    .split(/\s+/)
    .filter((part) => part && part !== "jr" && part !== "sr")
    .at(-1) ?? ""

// The same title, or one title starts with the other ("Opium" and "Opium: The Diary of an Addict").
// A title found inside another ("Deleuze and Guattari's Anti Oedipus") is a book about the book, so it does not agree.
function titlesAgree(wanted: string, found: string) {
  const a = titleKey(wanted)
  const b = titleKey(found)
  if (a.length < 3 || b.length < 3) return a === b
  return a.startsWith(b) || b.startsWith(a)
}

// Edit distance, for spellings that differ by a letter ("Dostoevsky" and "Dostoyevsky").
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (const [i, ca] of [...a].entries()) {
    const next = [i + 1]
    for (const [j, cb] of [...b].entries())
      next.push(Math.min((row[j + 1] ?? 0) + 1, (next[j] ?? 0) + 1, (row[j] ?? 0) + (ca === cb ? 0 : 1)))
    row = next
  }
  return row[b.length] ?? 0
}

const namesAgree = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 6 && distance(a, b) <= 1)
const authorsAgree = (wanted: string, found: string[] = []) =>
  found.some((name) => namesAgree(surname(name), surname(wanted)))

// Image rows in the post sections: | ![[vault/path.jpg\|110]] | … | Book text. Author. |
// Width 110 is a cover cropped from a post. Width 160 is a quote card that shows the cover.
type ImageRow = { path: string; width: number; text: string }

function imageRows(markdown: string): ImageRow[] {
  const rows: ImageRow[] = []
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^\| !\[\[([^\\|\]]+)\\\|(\d+)\]\] \|(.*)\|$/.exec(line)
    if (!match?.[1] || !match[2] || match[3] === undefined) continue
    const text =
      match[3]
        .split("|")
        .map((cell) => cell.trim())
        .at(-1) ?? ""
    rows.push({ path: match[1], width: Number(match[2]), text })
  }
  return rows
}

// A row shows a book when its text starts with the title and the title ends there:
// "The Kybalion: Hermetic Philosophy" shows The Kybalion, "The Kybalion for Witches" does not.
const loose = (s: string) =>
  fold(s)
    .replace(/&/g, "and")
    .replace(/^(the|a|an)\s+/, "")

function rowShows(row: ImageRow, title: string) {
  const want = loose(queryTitle(title))
  // "Aleister Crowley's Four Books of Magick" shows Four Books of Magick.
  for (const text of [loose(row.text), loose(row.text).replace(/^[^:.]*?'s /, "")]) {
    if (!text.startsWith(want)) continue
    const next = text[want.length]
    if (next === undefined || ":.,;".includes(next) || (next === " " && /[?!.]$/.test(want))) return true
  }
  return false
}

// ISBN-13 "978…" to ISBN-10: drop the prefix and the check digit, then compute the ISBN-10 check digit.
function toIsbn10(isbn: string) {
  if (/^\d{9}[\dX]$/i.test(isbn)) return isbn.toUpperCase()
  if (!/^978\d{10}$/.test(isbn)) return null
  const core = isbn.slice(3, 12)
  const sum = [...core].reduce((total, digit, i) => total + Number(digit) * (10 - i), 0)
  const check = (11 - (sum % 11)) % 11
  return core + (check === 10 ? "X" : String(check))
}

const exists = (url: URL | string) =>
  access(url).then(
    () => true,
    () => false,
  )

const slug = (title: string) =>
  loose(title)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

async function vaultFor(note: string) {
  if (process.env.SHELF_VAULT) return resolve(process.env.SHELF_VAULT)
  const folder = dirname(note)
  for (let dir = folder; dir !== dirname(dir); dir = dirname(dir)) {
    if (await exists(join(dir, ".obsidian"))) return dir
  }
  return folder
}

async function downloadCover(url: string, target: URL, minBytes: number) {
  if (await exists(target)) return true
  try {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(10_000) })
    if (!response.ok) return false
    const bytes = Buffer.from(await response.arrayBuffer())
    if (bytes.length <= minBytes) return false
    await writeFile(target, bytes)
    return true
  } catch {
    return false
  } finally {
    await pause(200)
  }
}

async function coverFor(
  book: Book,
  rows: ImageRow[],
  note: string,
  vault: string,
): Promise<Pick<Book, "cover" | "coverFrom">> {
  const own = join(dirname(note), basename(note, extname(note)), "covers")
  for (const extension of ["jpg", "png"]) {
    const file = `${slug(book.title)}.${extension}`
    try {
      await copyFile(join(own, file), new URL(`own-${file}`, coversDir))
      return { cover: `/covers/own-${file}`, coverFrom: "own" }
    } catch {
      // Try the other sources when this cover is missing or unreadable.
    }
  }
  const fromPost = async (row: ImageRow | undefined, from: "post" | "card") => {
    if (!row) return null
    const file = encodeURIComponent(basename(row.path))
    const target = new URL(file, coversDir)
    if (!(await exists(target))) {
      for (const base of new Set([dirname(note), vault])) {
        try {
          await copyFile(resolve(base, row.path), target)
          break
        } catch {
          // An embedded image can be relative to the note or the vault.
        }
      }
    }
    return (await exists(target)) ? { cover: `/covers/${file}`, coverFrom: from } : null
  }
  const crop = await fromPost(
    rows.find((row) => row.width === 110 && rowShows(row, book.title)),
    "post",
  )
  if (crop) return crop
  // By cover id first, then by ISBN. default=false: a missing cover is a 404, not a blank placeholder.
  const { cover: id, isbn } = book.openLibrary ?? {}
  const tries = [
    id ? { file: `ol-${id}.jpg`, path: `id/${id}` } : null,
    isbn ? { file: `ol-isbn-${isbn}.jpg`, path: `isbn/${isbn}` } : null,
  ]
  for (const attempt of tries) {
    if (!attempt) continue
    const target = new URL(attempt.file, coversDir)
    if (await downloadCover(`https://covers.openlibrary.org/b/${attempt.path}-L.jpg?default=false`, target, 0))
      return { cover: `/covers/${attempt.file}`, coverFrom: "open library" }
  }
  const isbn10 = isbn ? toIsbn10(isbn) : null
  if (isbn10) {
    const file = `amazon-${isbn10}.jpg`
    if (
      await downloadCover(
        `https://images-na.ssl-images-amazon.com/images/P/${isbn10}.01.L.jpg`,
        new URL(file, coversDir),
        1000,
      )
    )
      return { cover: `/covers/${file}`, coverFrom: "amazon" }
  }
  const card = await fromPost(
    rows.find((row) => row.width === 160 && rowShows(row, book.title)),
    "card",
  )
  return card ?? { cover: null, coverFrom: null }
}

const pause = (ms: number) =>
  new Promise((done) => {
    setTimeout(done, ms)
  })

// The title to search for: no subtitle and no volume number.
const queryTitle = (title: string) => (title.split(":")[0] ?? title).replace(/,\s*vol\.?\s*\d+$/i, "")

async function search(query: Record<string, string>): Promise<Doc[]> {
  const params = new URLSearchParams({ ...query, limit: "10", fields: FIELDS })
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`https://openlibrary.org/search.json?${params}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(10_000),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const body = (await response.json()) as { docs: Doc[] }
      return body.docs
    } catch (error) {
      if (attempt === 3) throw error
      await pause(2000 * attempt)
    }
  }
}

const EBOOKS = new Set<Ebook>(["public", "borrowable", "printdisabled", "no_ebook"])
const ebook = (value: string | undefined): Ebook => (EBOOKS.has(value as Ebook) ? (value as Ebook) : "no_ebook")

async function lookUp(title: string, authorCell: string, posts: number[]): Promise<Book> {
  const author = cleanAuthor(authorCell)
  const base = { title, author, posts, cover: null, coverFrom: null }
  // No author on the cover: a title alone matches too many books (Necronomicon), so no match is claimed.
  if (!author) return { ...base, status: "no author" }
  try {
    const agree = (docs: Doc[]) =>
      docs.filter((doc) => titlesAgree(title, doc.title) && authorsAgree(firstAuthor(author), doc.author_name))
    const exact = (doc: Doc) => (titleKey(doc.title) === titleKey(title) ? 1 : 0)
    const byAuthor = await search({ title: queryTitle(title), author: firstAuthor(author) })
    let agreeing = agree(byAuthor)
    // Open Library may spell the author another way ("Charles T. Munger"): search by title alone, then by free text,
    // and check the author each time.
    for (const query of [{ title: queryTitle(title) }, { q: `${queryTitle(title)} ${firstAuthor(author)}` }]) {
      if (agreeing.length) break
      await pause(400)
      agreeing = agree(await search(query))
    }
    // The exact title first, then the work with the most editions: reprints and companions have fewer.
    agreeing = agreeing.toSorted((x, y) => exact(y) - exact(x) || (y.edition_count ?? 0) - (x.edition_count ?? 0))
    const best = agreeing[0]
    if (!best) return { ...base, status: "no match" }
    return {
      ...base,
      status: "match",
      openLibrary: {
        key: best.key,
        title: best.title,
        authors: best.author_name ?? [],
        firstYear: best.first_publish_year ?? null,
        editions: best.edition_count ?? 0,
        isbn:
          best.isbn?.find((isbn) => /^\d{13}$/.test(isbn)) ??
          best.isbn?.find((isbn) => /^\d{9}[\dX]$/i.test(isbn)) ??
          null,
        ebook: ebook(best.ebook_access),
        archive: best.ia?.[0] ?? null,
        // Open Library often splits a book into several records, and the main one can lack a cover
        // ("Beyond Good and Evil" sits under its German title). Any agreeing record's cover shows the same book.
        // The author search already filtered by author, so a record there with the same title is the same book,
        // whatever the spelling of the name ("Fiódor Dostoievski" for White Nights).
        cover:
          [best, ...agreeing, ...byAuthor.filter((doc) => exact(doc))].map(coverOf).find((id) => id !== undefined) ??
          null,
      },
    }
  } catch (error) {
    return { ...base, status: "failed", error: String(error) }
  }
}

async function run() {
  const input = process.argv[2] ?? process.env.SHELF_NOTE
  if (!input) throw new Error("Pass the reading note path to just shelf-lookup or set SHELF_NOTE.")
  const notePath = resolve(input)
  const vault = await vaultFor(notePath)
  const markdown = await readFile(notePath, "utf8")
  const posts = parsePosts(markdown)
  const rows = tableRows(markdown, "All Books")
  const images = imageRows(markdown)
  await mkdir(coversDir, { recursive: true })
  const books: Book[] = []
  for (const [title = "", author = "", postCell = ""] of rows) {
    const postNumbers = postIds(postCell)
    const found = await lookUp(title, author, postNumbers)
    const book = { ...found, ...(await coverFor(found, images, notePath, vault)) }
    books.push(book)
    const match = book.openLibrary
      ? `${book.openLibrary.title} | ${book.openLibrary.authors.slice(0, 2).join(", ")}`
      : ""
    process.stdout.write(`${book.status.padEnd(9)} ${(book.coverFrom ?? "no cover").padEnd(12)} ${title} -> ${match}\n`)
    await pause(400)
  }

  const shelf: Shelf = { builtAt: new Date().toISOString(), note: relative(vault, notePath), posts, books }
  await mkdir(new URL(".", outPath), { recursive: true })
  await writeFile(outPath, `${JSON.stringify(shelf, null, 2)}\n`)
  const count = (status: Book["status"]) => books.filter((b) => b.status === status).length
  process.stdout.write(
    `\n${books.length} books: ${count("match")} matched, ${count("no match")} no match, ${count("no author")} no author, ${count("failed")} failed\n`,
  )
  const covers = (from: Book["coverFrom"]) => books.filter((b) => b.coverFrom === from).length
  process.stdout.write(
    `covers: ${covers("own")} your own, ${covers("post")} from posts, ${covers("open library")} from Open Library, ${covers("amazon")} from Amazon, ${covers("card")} quote cards, ${covers(null)} none\n`,
  )
}

const postIds = (cell: string) => [
  ...new Set(
    cell
      .split(",")
      .map((n) => n.trim())
      .filter((n) => /^\d+$/.test(n))
      .map(Number)
      .filter((n) => Number.isSafeInteger(n) && n > 0),
  ),
]

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await run()

export { tableRows, toIsbn10, postIds }
