import { Separator } from "@ui-sdk/react/separator"
import type { ReactNode } from "react"

type FlagProps = { tone?: "solid" | "line"; children: ReactNode }

function Flag({ tone = "line", children }: FlagProps) {
  return (
    <span data-m="flag" data-tone={tone}>
      {children}
    </span>
  )
}

type Pair = { key: string; label: string; value: ReactNode }

function KeyValue({ pairs }: { pairs: Pair[] }) {
  return (
    <dl data-m="kv">
      {pairs.map((pair) => (
        <div key={pair.key}>
          <dt>{pair.label}</dt>
          <dd>{pair.value}</dd>
        </div>
      ))}
    </dl>
  )
}

type Column = { key: string; label: string }
type Row = { key: string; cells: Record<string, ReactNode>; mark?: "pick" | "ref" | "delta" | undefined; muted?: boolean | undefined }

function Grid({ caption, columns, rows }: { caption: string; columns: Column[]; rows: Row[] }) {
  return (
    <div data-m="table-wrap">
    <table data-m="table">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key} scope="col">
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} data-mark={row.mark} data-muted={row.muted || undefined}>
            {columns.map((column, index) =>
              index === 0 ? (
                <th key={column.key} scope="row">
                  {row.cells[column.key]}
                </th>
              ) : (
                <td key={column.key}>{row.cells[column.key]}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  )
}

function Rule() {
  return <Separator data-m="rule" />
}

export { Flag, Grid, KeyValue, Rule }
export type { Column, FlagProps, Pair, Row }
