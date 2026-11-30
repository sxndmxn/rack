import { bookKey, pad2, posts, storeLinks } from "../books"
import type { Book } from "../types"

function Row({ book }: { book: Book }) {
  const match = book.openLibrary
  return (
    <tr>
      <th scope="row">
        {match ? (
          <a
            href={`https://openlibrary.org${match.key}`}
            target="_blank"
            rel="noreferrer"
            aria-label={`${book.title} on Open Library (opens in a new tab)`}
          >
            <cite>{book.title}</cite>
          </a>
        ) : (
          <cite>{book.title}</cite>
        )}
        <br />
        <small>{book.author ?? "Author not shown"}</small>
      </th>
      <td>
        <ul>
          {storeLinks(book).map((link) => (
            <li key={link.label}>
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                aria-label={`${link.label}: ${book.title} (opens in a new tab)`}
              >
                {link.label}
                <span aria-hidden="true">{" ↗"}</span>
              </a>
            </li>
          ))}
        </ul>
      </td>
      <td>
        <ul>
          {book.posts.map((n) => {
            const post = posts.get(n)
            return (
              <li key={n}>
                {post ? (
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noreferrer"
                    translate="no"
                    aria-label={`${pad2(n)} ${post.name} (opens in a new tab)`}
                  >
                    {pad2(n)} {post.name}
                    <span aria-hidden="true">{" ↗"}</span>
                  </a>
                ) : (
                  pad2(n)
                )}
              </li>
            )
          })}
        </ul>
      </td>
    </tr>
  )
}

function Table({ books }: { books: Book[] }) {
  return (
    <div role="region" aria-label="Books" tabIndex={0}>
      <table>
        <caption>Where to get each book</caption>
        <thead>
          <tr>
            <th scope="col">Book</th>
            <th scope="col">Where</th>
            <th scope="col">Lists</th>
          </tr>
        </thead>
        <tbody>
          {books.map((book) => (
            <Row key={bookKey(book)} book={book} />
          ))}
        </tbody>
      </table>
    </div>
  )
}

export { Table }
