"use client"

import { Field, FieldLabel } from "@ui-sdk/react/field"
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"

type FilterOption<T extends string> = { value: T; label: string; count?: number }

type FilterProps<T extends string> = {
  label: string
  options: FilterOption<T>[]
  value: T
  onValueChange: (value: T) => void
}

const pad = (n: number) => String(n).padStart(2, "0")

function Filter<T extends string>({ label, options, value, onValueChange }: FilterProps<T>) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <SegmentedControl<T>
        value={value}
        onValueChange={(next) => {
          if (next !== null) onValueChange(next)
        }}
      >
        <SegmentedControlIndicator />
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>
            {option.label}
            {option.count === undefined ? null : <small>{pad(option.count)}</small>}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </Field>
  )
}

export { Filter }
export type { FilterOption }
