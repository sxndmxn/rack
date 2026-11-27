import type { ReactNode } from "react"

type ShellProps = {
  title: string
  meta?: ReactNode
  toolbar?: ReactNode
  children: ReactNode
}

function Shell({ title, meta, toolbar, children }: ShellProps) {
  return (
    <div data-m="shell">
      <a data-m="skip" href="#content">
        Skip to content
      </a>
      <header data-m="head">
        <h1 data-m="title">{title}</h1>
        {meta ? <p data-m="meta">{meta}</p> : null}
      </header>
      {toolbar ? <div data-m="toolbar">{toolbar}</div> : null}
      <main data-m="body" id="content" tabIndex={-1}>
        {children}
      </main>
    </div>
  )
}

export { Shell }
export type { ShellProps }
