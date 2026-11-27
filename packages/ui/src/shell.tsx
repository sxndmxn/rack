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
      <header data-m="head">
        <h1 data-m="title">{title}</h1>
        {meta ? <p data-m="meta">{meta}</p> : null}
      </header>
      {toolbar ? <div data-m="toolbar">{toolbar}</div> : null}
      <main data-m="body">{children}</main>
    </div>
  )
}

export { Shell }
export type { ShellProps }
