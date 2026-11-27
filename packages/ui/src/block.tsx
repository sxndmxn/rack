import type { ReactNode } from "react"

type BlockProps = {
  image?: string | undefined
  alt?: string
  priority?: boolean
  title: ReactNode
  lines?: ReactNode[]
  flags?: ReactNode
}

// Renders only spans: a Block sits inside a trigger button, which allows phrasing content only.
// The image alt defaults to empty because the caption already names the piece.
function Block({ image, alt = "", priority = false, title, lines = [], flags }: BlockProps) {
  return (
    <span data-m="block">
      <span data-m="block-frame">
        {image ? (
          <img
            src={image}
            alt={alt}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            draggable={false}
          />
        ) : null}
      </span>
      <span data-m="block-caption">
        <span data-m="block-title" translate="no">
          {title}
        </span>
        {lines.map((line, index) => (
          <span data-m="block-line" key={index}>
            {line}
          </span>
        ))}
        {flags ? <span data-m="flags">{flags}</span> : null}
      </span>
    </span>
  )
}

export { Block }
export type { BlockProps }
