import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'

export interface SegmentOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

export interface SegmentedControlProps<T extends string> {
  legend: string
  /** Hide the legend visually while keeping it as the group's accessible name. */
  hideLegend?: boolean
  /** Short visible explanation, also the group's accessible description. */
  hint?: string
  options: readonly SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
}

/**
 * Single-choice segmented control built on native radios (A11Y-013): arrow keys move the selection,
 * Tab enters and leaves the group, and only the checked option is in the Tab order.
 */
export function SegmentedControl<T extends string>({ legend, hideLegend = false, hint, options, value, onChange }: SegmentedControlProps<T>) {
  const name = useId()
  const hintId = `${name}-hint`
  return (
    <fieldset className="min-w-0" aria-describedby={hint ? hintId : undefined}>
      <legend className={hideLegend ? 'sr-only' : 'mb-2 font-medium text-ink'}>{legend}</legend>
      {hint && <p id={hintId} className="mb-2 text-sm text-ink-muted">{hint}</p>}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-line-control bg-card p-1">
        {options.map((option) => {
          const Icon = option.icon
          const checked = option.value === value
          return (
            <label
              key={option.value}
              className={`relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-4 font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                checked ? 'bg-accent-soft text-accent ring-1 ring-accent' : 'text-ink hover:bg-muted-surface'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => {
                  onChange(option.value)
                }}
                className="sr-only"
              />
              {Icon && <Icon aria-hidden="true" size={18} />}
              {option.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
