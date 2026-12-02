import { AlarmClock } from 'lucide-react'
import { Link } from 'react-router'
import { PRIORITY_LABEL } from '../../core/agenda/describe'
import { applyDisplayFilters } from '../../core/agenda/displayFilters'
import { itemsInRange } from '../../core/agenda/agenda'
import { isOverdue, sortTasks, TASK_STATUS_LABEL, taskProgress, taskStatus } from '../../core/schedule/taskStatus'
import { addDaysToLocalDate, localDateOf } from '../../core/time/dates'
import { formatShortDate, formatTime } from '../../core/time/format'
import { Button } from '../../shared/ui/Button'
import { PageHeading } from '../../shared/ui/PageHeading'
import { useAppSnapshot, useNow, useToday } from '../../state/hooks'
import { EventCard, useCardProps } from '../event-card'
import { usePreview } from '../event-preview'
import { FilterSummary } from '../filters'
import { useFocusMode } from './useFocusMode'

const FOCUS_NOTICE = 'Focus Mode hides the sidebar, legend and free-time rows. Nothing is deleted.'
const UPCOMING_DAYS = 14
const UPCOMING_COUNT = 3
const IMPORTANT_WITHIN_MS = 72 * 3_600_000

/** A calm, reversible view of what is next and which tasks matter now (FR-021, SPEC §2.1). */
export function FocusPage() {
  const snapshot = useAppSnapshot()
  const now = useNow()
  const today = useToday()
  const focus = useFocusMode()
  const preview = usePreview()
  const card = useCardProps(preview.open)
  const zone = snapshot.preferences.timeZone

  if (!focus.active) {
    return (
      <>
        <PageHeading title="Focus Mode" />
        <div className="flex max-w-prose flex-col items-start gap-4">
          <p>
            A calmer view with only what is next and your important tasks. Cards switch to Minimal and the sidebar is hidden.
            Exiting brings back your previous view and filters.
          </p>
          <Button variant="primary" onClick={() => void focus.enter()}>Enter Focus Mode</Button>
        </div>
      </>
    )
  }

  // Next up: the rest of today, then the next few items, after display filters (never hidden silently).
  const byDate = itemsInRange(snapshot, today, addDaysToLocalDate(today, UPCOMING_DAYS), { visibleOnly: false })
  const seen = new Set<string>()
  const hidden = new Set<string>()
  const todayLeft = []
  const later = []
  for (const [date, list] of byDate) {
    const { shown } = applyDisplayFilters(list, snapshot, { date })
    for (const item of list) if (!shown.includes(item)) hidden.add(item.id)
    for (const item of shown) {
      if (seen.has(item.id) || Date.parse(item.end) <= now.getTime()) continue
      seen.add(item.id)
      if (date === today) todayLeft.push(item)
      else later.push(item)
    }
  }
  const nextUp = [...todayLeft, ...later.slice(0, UPCOMING_COUNT)]

  const important = sortTasks(snapshot.flexibleTasks).filter((t) => !t.completedAt && (t.priority === 'high' || Date.parse(t.deadline) - now.getTime() <= IMPORTANT_WITHIN_MS))

  return (
    <>
      <PageHeading title="Focus Mode" />
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-line-control bg-muted-surface p-4">
          <p className="min-w-0 flex-1">{FOCUS_NOTICE}</p>
          <Button onClick={() => void focus.exit()}>Exit Focus Mode</Button>
        </div>
        <FilterSummary hiddenCount={hidden.size} />

        <section aria-labelledby="next-up-heading">
          <h2 id="next-up-heading" className="mb-2 text-lg font-semibold">Next up</h2>
          {nextUp.length === 0 ? (
            <p className="text-ink-muted">Nothing else today or in the next two weeks.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {nextUp.map((item) => <li key={item.id}><EventCard {...card(item)} /></li>)}
            </ul>
          )}
        </section>

        <section aria-labelledby="important-heading">
          <h2 id="important-heading" className="mb-2 text-lg font-semibold">Important tasks</h2>
          <p className="mb-2 text-sm text-ink-muted">High priority, or due within 3 days.</p>
          {important.length === 0 ? (
            <p className="text-ink-muted">No urgent or high-priority tasks.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {important.map((task) => {
                const status = taskStatus(task, taskProgress(snapshot, task.id))
                const priority = PRIORITY_LABEL[task.priority]
                return (
                  <li key={task.id} className="rounded-xl border border-line bg-card p-3">
                    <span data-task-title className="font-semibold">{task.title}</span>
                    <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                      <span>Due {formatShortDate(localDateOf(task.deadline, zone))}, {formatTime(task.deadline, zone)}</span>
                      {isOverdue(task, now) && <span className="inline-flex items-center gap-1 font-medium text-danger"><AlarmClock aria-hidden="true" size={16} />Overdue</span>}
                      {priority && <span className="font-medium">{priority}</span>}
                      <span>{TASK_STATUS_LABEL[status]}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <Link to="/tasks" className="mt-2 inline-flex min-h-11 items-center text-accent underline">Open all tasks</Link>
        </section>
      </div>
    </>
  )
}
