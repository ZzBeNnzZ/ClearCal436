import type { LocalDate } from '../../core/model/types'
import { setVisibleWeeks } from '../../core/services/preferences'
import { addDaysToLocalDate } from '../../core/time/dates'
import { formatMonthDay } from '../../core/time/format'
import { Button } from '../../shared/ui/Button'
import { useAppSnapshot } from '../../state/hooks'
import { useFilterCommand } from './useFilterCommand'

/**
 * One checkbox per displayed month row (FR-015). Every week is shown by default; unchecking hides that week's
 * cards but keeps its dates. An empty selection means "all weeks", so hiding the last week shows them all again.
 */
export function WeekFilter({ weekKeys }: { weekKeys: readonly LocalDate[] }) {
  const visible = useAppSnapshot().preferences.visibleWeekKeys
  const change = useFilterCommand({ weeks: true })
  const shown = (key: LocalDate) => visible.length === 0 || visible.includes(key)

  function toggle(key: LocalDate) {
    const next = new Set(visible.length === 0 ? weekKeys : visible)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    const coversMonth = weekKeys.every((k) => next.has(k))
    void change(setVisibleWeeks(next.size === 0 || coversMonth ? [] : [...next]))
  }

  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-semibold">Weeks</legend>
      {weekKeys.map((key) => (
        <label key={key} className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-6 shrink-0 accent-accent" checked={shown(key)} onChange={() => { toggle(key) }} />
          {formatMonthDay(key)} – {formatMonthDay(addDaysToLocalDate(key, 6))}
        </label>
      ))}
      {visible.length > 0 && <Button className="self-start" onClick={() => void change(setVisibleWeeks([]))}>Show all weeks</Button>}
    </fieldset>
  )
}
