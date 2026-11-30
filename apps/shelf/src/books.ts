import type { Book, Post, Shelf } from "./types"

const files = import.meta.glob<Shelf>("./data/books.json", { eager: true, import: "default" })
const shelf = files["./data/books.json"] ?? { builtAt: "", note: "", books: [], posts: [] }
// Each source row has a stable identity across filters, including books with the same title.
const ids = new Map(shelf.books.map((book, i) => [book, i]))
const bookKey = (book: Book) => ids.get(book)

const posts = new Map<number, Post>(shelf.posts.map((post) => [post.n, post]))

const pad2 = (n: number) => String(n).padStart(2, "0")

const online = (book: Book) => book.openLibrary?.ebook === "public" || book.openLibrary?.ebook === "borrowable"

type StoreLink = { label: string; href: string }

// Store searches: title plus the first author, so every edition and both new and used copies show.
function storeLinks(book: Book): StoreLink[] {
  const author = book.author?.split(/,| and /)[0]?.trim() ?? ""
  const query = encodeURIComponent(`${book.title} ${author}`.trim())
  const links = [
    { label: "Amazon", href: `https://www.amazon.com/s?k=${query}&i=stripbooks` },
    { label: "Bookshop", href: `https://bookshop.org/search?keywords=${query}` },
    {
      label: "AbeBooks",
      href: `https://www.abebooks.com/servlet/SearchResults?tn=${encodeURIComponent(book.title)}${author ? `&an=${encodeURIComponent(author)}` : ""}`,
    },
  ]
  const match = book.openLibrary
  if (match?.ebook === "public")
    links.push({
      label: "Read free",
      href: match.archive
        ? `https://archive.org/details/${encodeURIComponent(match.archive)}`
        : `https://openlibrary.org${match.key}`,
    })
  if (match?.ebook === "borrowable") links.push({ label: "Borrow", href: `https://openlibrary.org${match.key}` })
  return links
}

export { bookKey, online, pad2, posts, shelf, storeLinks, type StoreLink }
