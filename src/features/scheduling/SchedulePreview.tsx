import type { AppSnapshot } from '../../core/model/types'
import type { SelectedCandidate } from '../../core/scheduling/types'
import { formatDayHeading, formatTimeRange } from '../../core/time/format'
import { categoryInk } from '../../shared/styles/categoryInk'
import { Button } from '../../shared/ui/Button'
import { cardColorStyle } from '../event-card'
import { describeCandidate, buildPreview, type PreviewRow } from './model'
import { StepHeading } from './StepHeading'

const BADGE: Record<PreviewRow['kind'], string | null> = { existing: null, proposed: 'Proposed', removed: 'Will be removed' }

/**
 * The chosen option laid over the existing calendar. Reads the snapshot only: nothing here can change the calendar.
 * Proposed blocks are dashed with a text badge, and removed ones are struck through, so color is never the only cue.
 */
export function SchedulePreview({
  snapshot,
  now,
  candidate,
  index,
  applying,
  onBack,
  onCancel,
  onApply,
}: {
  snapshot: AppSnapshot
  now: Date
  candidate: SelectedCandidate
  index: number
  applying: boolean
  onBack: () => void
  onCancel: () => void
  onApply: () => void
}) {
  const zone = snapshot.preferences.timeZone
  const view = describeCandidate(candidate, snapshot)
  const preview = buildPreview(snapshot, candidate.candidate, now)
  const reorganize = candidate.candidate.mode === 'reorganize'
  return (
    <div className="flex flex-col gap-4">
      <StepHeading>
        Preview option {index + 1}: {view.label}
      </StepHeading>
      <p>{view.benefit}</p>
      {view.partial && (
        <p className="rounded-lg border-2 border-line-control bg-muted-surface p-3 font-medium">
          Partial schedule. Not scheduled: {view.unscheduled.map((u) => `${u.title} (${u.minutes} min)`).join(', ')}.
        </p>
      )}
      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        {view.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {reorganize && (
        <p>
          Changes to existing blocks: {preview.counts.kept} kept, {preview.counts.moved} moved, {preview.counts.replaced} replaced, {preview.counts.added} new.
        </p>
      )}
      <p className="text-sm text-ink-muted">This is a preview. Nothing changes until you choose Apply schedule. Proposed blocks are dashed and labeled “Proposed”{reorganize ? '; blocks that will be moved or replaced are struck through and labeled “Will be removed”' : ''}.</p>
      <div className="grid gap-4">
        {preview.days.map((day) => {
          const id = `preview-day-${day.date}`
          return (
            <section key={day.date} aria-labelledby={id}>
              <h4 id={id} className="mb-2 font-semibold">
                {formatDayHeading(day.date)}
              </h4>
              <ul className="grid gap-2">
                {day.rows.map((row) => {
                  const badge = BADGE[row.kind]
                  // Existing and proposed rows use the same solid category card as EventCard; removed rows stay muted.
                  const solid = row.kind !== 'removed' && row.color !== null
                  return (
                    <li
                      key={row.key}
                      className={`${solid ? 'event-card ' : ''}rounded-lg border px-3 py-2 ${row.kind === 'proposed' ? 'border-2 border-dashed border-accent bg-card' : row.kind === 'removed' ? 'border-line bg-muted-surface' : 'border-line bg-card'}`}
                      style={row.color ? { ...(solid ? cardColorStyle(row.color) : {}), borderInlineStartColor: categoryInk(row.color), borderInlineStartWidth: 4 } : undefined}
                    >
                      <p className={`flex flex-wrap items-center gap-x-2 ${row.kind === 'removed' ? 'line-through' : ''}`}>
                        <span className="tabular-nums text-sm text-ink-muted">{row.allDay ? 'All day' : formatTimeRange(row.start, row.end, zone)}</span>
                        <span className="font-medium">{row.title}</span>
                      </p>
                      {(badge ?? row.note) && (
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                          {badge && <span className={`rounded-md px-2 font-medium ${row.kind === 'proposed' ? 'bg-accent text-on-accent' : 'border border-line-control'}`}>{badge}</span>}
                          {row.note && <span>{row.note}</span>}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <Button onClick={onBack} disabled={applying}>
          Back
        </Button>
        <Button onClick={onCancel} disabled={applying}>
          Cancel
        </Button>
        <Button variant="primary" onClick={onApply} disabled={applying}>
          Apply schedule
        </Button>
      </div>
    </div>
  )
}
