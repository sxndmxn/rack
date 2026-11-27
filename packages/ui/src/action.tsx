import type { ReactNode } from "react"

type ActionProps = { href: string; children: ReactNode }

// The one primary action on a surface. It opens in a new tab, so it says so.
function Action({ href, children }: ActionProps) {
  return (
    <a data-m="action" href={href} target="_blank" rel="noreferrer">
      {children}
      <span data-m="action-mark" aria-hidden="true">
        {" ↗"}
      </span>
      <span data-m="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

export { Action }
export type { ActionProps }
