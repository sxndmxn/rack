"use client"

import { pad2 } from "./format"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"

type FilterOption<T extends string> = { value: T; label: string; count?: number }

type FilterProps<T extends string> = {
  label: string
  options: FilterOption<T>[]
  value: T
  disabled?: boolean
  onValueChange: (value: T) => void
}

function Filter<T extends string>({ label, options, value, onValueChange, disabled = false }: FilterProps<T>) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <SegmentedControl<T>
        disabled={disabled}
        value={value}
        onValueChange={(next) => {
          if (next !== null) onValueChange(next)
        }}
      >
        <SegmentedControlIndicator />
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>
            {option.label}
            {option.count === undefined ? null : <small>{pad2(option.count)}</small>}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
    </Field>
  )
}

// Options for a filter: All, then each choice that is present, with its count.
function presentOptions<T extends string>(choices: FilterOption<T>[], values: T[], all: T): FilterOption<T>[] {
  return choices
    .map((c) => ({ ...c, count: c.value === all ? values.length : values.filter((v) => v === c.value).length }))
    .filter((c) => c.value === all || c.count)
}

export { Filter, type FilterOption, presentOptions }
