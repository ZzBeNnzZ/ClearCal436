import { SlidersHorizontal } from 'lucide-react'
import type { LocalDate } from '../../core/model/types'
import { PriorityFilter } from './PriorityFilter'
import { WeekFilter } from './WeekFilter'

/** Collapsed by default to keep the page calm (A11Y-006); the active-filter summary is always visible. */
export function FilterPanel({ weekKeys }: { weekKeys?: readonly LocalDate[] }) {
  return (
    <details className="rounded-xl border border-line bg-card">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 font-semibold">
        <SlidersHorizontal aria-hidden="true" size={18} />
        Filters
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4 sm:flex-row sm:gap-10">
        <PriorityFilter weeks={weekKeys !== undefined} />
        {weekKeys && <WeekFilter weekKeys={weekKeys} />}
      </div>
    </details>
  )
}
