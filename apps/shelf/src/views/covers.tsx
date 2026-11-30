import { bookKey, pad2, posts, storeLinks } from "../books"
import type { Book } from "../types"

// Card contract, read-only card: an article with the cover, then one span per line.
// It holds several links, so it is an article, not a link card.
function Card({ book, priority }: { book: Book; priority: boolean }) {
  const free = book.openLibrary?.ebook === "public"
  const borrow = book.openLibrary?.ebook === "borrowable"
  return (
    <article>
      {book.cover ? (
        <img
          src={book.cover}
          alt=""
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          draggable={false}
        />
      ) : null}
      <b>{book.title}</b>
      <span>{book.author ?? "Author not shown"}</span>
      <span>
        {storeLinks(book).map((link, i) => (
          <span key={link.label}>
            {i ? " " : null}
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              aria-label={`${link.label}: ${book.title} (opens in a new tab)`}
            >
              {link.label}
              <span aria-hidden="true">{" ↗"}</span>
            </a>
          </span>
        ))}
      </span>
      <span translate="no">
        {book.posts
          .map((n) => `${pad2(n)} ${posts.get(n)?.name ?? ""}`.trim())
          .join(" · ")
          .toUpperCase()}
      </span>
      {free || borrow ? (
        <span>
          <mark>{free ? "Free online" : "Borrow online"}</mark>
        </span>
      ) : null}
    </article>
  )
}

function Covers({ books }: { books: Book[] }) {
  return (
    <ul>
      {books.map((book, i) => (
        <li key={bookKey(book)}>
          <Card book={book} priority={i < 12} />
        </li>
      ))}
    </ul>
  )
}

export { Covers }
