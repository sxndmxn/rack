// The shape of src/data/books.json, written by scripts/lookup.ts.

type Ebook = "public" | "borrowable" | "printdisabled" | "no_ebook"

type Post = { n: number; name: string; url: string; text: string }

type OpenLibraryMatch = {
  key: string
  title: string
  authors: string[]
  firstYear: number | null
  editions: number
  isbn: string | null
  ebook: Ebook
  archive: string | null
  cover: number | null
}

type Book = {
  title: string
  author: string | null
  posts: number[]
  // "no author": the cover shows none, so no match is claimed. "failed": the request failed; run the lookup again.
  status: "match" | "no match" | "no author" | "failed"
  openLibrary?: OpenLibraryMatch
  // A path under public/, such as "/covers/racc-01.jpg", or null when no cover was found.
  cover: string | null
  // "own": a file in the vault's covers/ folder. "post": the cover cropped from the X post.
  // "open library" or "amazon": that site's cover. "card": the post's quote card.
  coverFrom: "own" | "post" | "open library" | "amazon" | "card" | null
  error?: string
}

type Shelf = { builtAt: string; note: string; posts: Post[]; books: Book[] }

export { type Book, type Ebook, type OpenLibraryMatch, type Post, type Shelf }
