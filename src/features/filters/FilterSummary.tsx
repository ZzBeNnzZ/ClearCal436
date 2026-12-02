import { Filter } from 'lucide-react'
import { describeActiveFilters, filtersActive } from '../../core/agenda/displayFilters'
import { resetFilters } from '../../core/services/preferences'
import { Button } from '../../shared/ui/Button'
import { useAppSnapshot } from '../../state/hooks'
import { useFilterCommand } from './useFilterCommand'

/** Says what filters are on and how many items they hide, with Reset (FR-015, A11Y-006). Hidden while unfiltered. */
export function FilterSummary({ hiddenCount, weeks = false }: { hiddenCount: number; weeks?: boolean }) {
  const snapshot = useAppSnapshot()
  const change = useFilterCommand({ weeks })
  if (!filtersActive(snapshot, { weeks })) return null
  return (
    <section aria-label="Active filters" className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-line-control bg-muted-surface p-3">
      <Filter aria-hidden="true" size={18} className="shrink-0" />
      <p className="min-w-0 flex-1">
        {describeActiveFilters(snapshot, { weeks })}. {hiddenCount} {hiddenCount === 1 ? 'item' : 'items'} hidden.
      </p>
      <Button onClick={() => void change(resetFilters())}>Reset filters</Button>
    </section>
  )
}
