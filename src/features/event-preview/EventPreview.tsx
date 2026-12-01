import { describeRecurrence, itemTimeText, PRIORITY_LABEL } from '../../core/agenda/describe'
import type { AgendaItem } from '../../core/agenda/agenda'
import { formatDayHeading } from '../../core/time/format'
import { useAppSnapshot } from '../../state/hooks'
import { selectCategoryById } from '../../state/selectors'
import { Button } from '../../shared/ui/Button'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { useEventEditor } from '../event-editor'

/** Full details of one item with Edit and Delete (FR-006, FR-014 "expand any card"). */
export function EventPreviewBody({ item, onDone }: { item: AgendaItem; onDone: () => void }) {
  const snapshot = useAppSnapshot()
  const editor = useEventEditor()
  const event = item.occurrence.event
  const category = selectCategoryById(snapshot, item.categoryId)
  const calendar = snapshot.calendars.find((c) => c.id === item.calendarId)
  const base = snapshot.fixedEvents.find((e) => e.id === item.occurrence.eventId)
  const repeat = describeRecurrence(base?.recurrence)
  const priority = PRIORITY_LABEL[item.priority]
  const zone = snapshot.preferences.timeZone

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="font-medium text-ink-muted">When</dt>
        <dd>
          {formatDayHeading(item.occurrence.startDate)} · {itemTimeText(item, zone)}
          {repeat && <span className="block text-sm text-ink-muted">{repeat}</span>}
        </dd>
        <dt className="font-medium text-ink-muted">Category</dt>
        <dd className="flex items-center gap-2">
          <CategoryIcon name={category?.icon ?? 'Calendar'} size={18} style={{ color: category?.color }} />
          {category?.name ?? 'Other'}
        </dd>
        <dt className="font-medium text-ink-muted">Calendar</dt>
        <dd>{calendar?.name ?? 'Unknown calendar'}</dd>
        <dt className="font-medium text-ink-muted">Type</dt>
        <dd>Fixed event{event.busy ? '' : ' · shown as free'}</dd>
        {priority && (
          <>
            <dt className="font-medium text-ink-muted">Priority</dt>
            <dd>{priority}</dd>
          </>
        )}
        {event.location !== undefined && (
          <>
            <dt className="font-medium text-ink-muted">Location</dt>
            <dd>{event.location}</dd>
          </>
        )}
        {event.tags.length > 0 && (
          <>
            <dt className="font-medium text-ink-muted">Tags</dt>
            <dd>{event.tags.join(', ')}</dd>
          </>
        )}
      </dl>
      {event.description !== undefined && <p className="whitespace-pre-line">{event.description}</p>}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          onClick={() => {
            onDone()
            editor.openEdit(item)
          }}
        >
          Edit
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onDone()
            editor.openDelete(item)
          }}
        >
          Delete
        </Button>
      </div>
    </div>
  )
}
