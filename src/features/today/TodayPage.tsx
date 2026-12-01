import type { Density } from '../../core/model/types'
import { setDensity } from '../../core/services/preferences'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { selectCategoryById } from '../../state/selectors'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { PageHeading } from '../../shared/ui/PageHeading'
import { SegmentedControl } from '../../shared/ui/SegmentedControl'
import { useAnnounce } from '../../shared/ui/useAnnounce'

const DENSITY_OPTIONS = [
  { value: 'minimal', label: 'Minimal' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'detailed', label: 'Detailed' },
] as const satisfies readonly { value: Density; label: string }[]

/** Phase 0 Today: proves the live data flow (repository → store → view → command → repository). Agenda arrives in Phase 1. */
export function TodayPage() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()

  async function changeDensity(density: Density) {
    const result = await run(setDensity(density))
    const label = DENSITY_OPTIONS.find((o) => o.value === density)?.label ?? density
    if (result.ok) announce(`Information density set to ${label}`)
    else announce(describeFailure(result.error), 'assertive')
  }

  return (
    <>
      <PageHeading title="Today" />
      <div className="mb-8">
        <SegmentedControl<Density> legend="Information density" options={DENSITY_OPTIONS} value={snapshot.preferences.density} onChange={(d) => void changeDensity(d)} />
      </div>
      <section aria-labelledby="calendars-heading">
        <h2 id="calendars-heading" className="mb-3 text-xl font-semibold">
          Your calendars
        </h2>
        {snapshot.calendars.length === 0 ? (
          <p className="text-ink-muted">No calendars yet.</p>
        ) : (
          <ul aria-labelledby="calendars-heading" className="grid gap-2 sm:grid-cols-2">
            {snapshot.calendars.map((calendar) => {
              const category = selectCategoryById(snapshot, calendar.categoryId)
              const categoryName = category?.name ?? 'Other'
              return (
                <li
                  key={calendar.id}
                  aria-label={`${calendar.name} calendar, ${categoryName} category`}
                  className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-card px-4 py-2"
                  style={{ borderInlineStartColor: category?.color, borderInlineStartWidth: 4 }}
                >
                  <CategoryIcon name={category?.icon ?? 'Calendar'} size={20} style={{ color: category?.color }} />
                  <span className="font-medium">{calendar.name}</span>
                  <span className="ml-auto text-sm text-ink-muted">{categoryName}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </>
  )
}
