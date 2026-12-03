import { useId } from 'react'
import { setDensity } from '../../core/services/preferences'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { DENSITY_OPTIONS } from './densityOptions'

/**
 * Information density (FR-014): three native radios so arrow keys, Tab and Space behave like any radio group
 * (A11Y-013). Saving is display-only, so it never disturbs an Undo that is still on offer (FR-022).
 */
export function DensitySection() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const name = useId()
  const hintId = useId()

  async function choose(density: (typeof DENSITY_OPTIONS)[number]) {
    const result = await run(setDensity(density.value), { undoable: false })
    if (result.ok) announce(`Information density set to ${density.label}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  return (
    <fieldset aria-describedby={hintId} className="min-w-0">
      <legend className="mb-1 font-medium text-ink">Information Density</legend>
      <p id={hintId} className="mb-3 text-sm text-ink-muted">
        Changes how much each card shows. Nothing is deleted.
      </p>
      <div className="flex flex-col gap-2">
        {DENSITY_OPTIONS.map((option) => {
          const checked = snapshot.preferences.density === option.value
          const inputId = `${name}-${option.value}`
          return (
            <div
              key={option.value}
              className={`relative flex items-start gap-3 rounded-lg border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
                checked ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line-control bg-card hover:bg-muted-surface'
              }`}
            >
              <input
                id={inputId}
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                aria-describedby={`${inputId}-description`}
                onChange={() => void choose(option)}
                className="mt-0.5 size-6 shrink-0 accent-accent"
              />
              {/* The stretched label makes the whole card clickable without a click handler on a div. */}
              <div className="min-w-0">
                <label htmlFor={inputId} className="block cursor-pointer font-medium text-ink after:absolute after:inset-0 after:content-['']">
                  {option.label}
                </label>
                <p id={`${inputId}-description`} className="text-sm text-ink-muted">
                  {option.description}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
