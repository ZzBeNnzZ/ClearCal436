import { describeRecurrence, itemTimeText, PRIORITY_LABEL } from '../../core/agenda/describe'
import type { AgendaItem, BlockAgendaItem, EventAgendaItem } from '../../core/agenda/agenda'
import { formatMinutes, TASK_STATUS_LABEL, taskProgress, taskStatus } from '../../core/schedule/taskStatus'
import { cancelBlock } from '../../core/services/blocks'
import { localDateOf } from '../../core/time/dates'
import { formatDayHeading, formatShortDate, formatTime } from '../../core/time/format'
import { useAppSnapshot } from '../../state/hooks'
import { selectCategoryById } from '../../state/selectors'
import { Button } from '../../shared/ui/Button'
import { categoryInk } from '../../shared/styles/categoryInk'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { useEventEditor } from '../event-editor'
import { useUndoableCommand } from '../tasks'
import { ConflictNotice, useBlockConflicts } from '../scheduling'
import type { MoveMode } from './previewContext'

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-medium text-ink-muted">{term}</dt>
      <dd>{children}</dd>
    </>
  )
}

/** "2 of 3 hours scheduled", or "45 minutes of 1 hour scheduled". */
function scheduledText(scheduled: number, total: number): string {
  const scheduledPart = scheduled % 60 === 0 && total % 60 === 0 && scheduled > 0 ? String(scheduled / 60) : formatMinutes(scheduled)
  return `${scheduledPart} of ${formatMinutes(total)} scheduled`
}

/** Full details of one item (FR-014 "expand any card"): fixed events and flexible task blocks. */
export function EventPreviewBody({ item, onDone, onMoveBlock }: { item: AgendaItem; onDone: () => void; onMoveBlock: (item: BlockAgendaItem, mode?: MoveMode) => void }) {
  return item.kind === 'event' ? <EventBody item={item} onDone={onDone} /> : <BlockBody item={item} onDone={onDone} onMoveBlock={onMoveBlock} />
}

function Common({ item }: { item: AgendaItem }) {
  const snapshot = useAppSnapshot()
  const category = selectCategoryById(snapshot, item.categoryId)
  const calendar = snapshot.calendars.find((c) => c.id === item.calendarId)
  const priority = PRIORITY_LABEL[item.priority]
  return (
    <>
      <Row term="Category">
        <span className="flex items-center gap-2">
          <CategoryIcon name={category?.icon ?? 'Calendar'} size={18} style={{ color: category ? categoryInk(category.color) : undefined }} />
          {category?.name ?? 'Other'}
        </span>
      </Row>
      <Row term="Calendar">{calendar?.name ?? 'Unknown calendar'}</Row>
      {priority && <Row term="Priority">{priority}</Row>}
    </>
  )
}

function EventBody({ item, onDone }: { item: EventAgendaItem; onDone: () => void }) {
  const snapshot = useAppSnapshot()
  const editor = useEventEditor()
  const event = item.occurrence.event
  const base = snapshot.fixedEvents.find((e) => e.id === item.occurrence.eventId)
  const repeat = describeRecurrence(base?.recurrence)
  const zone = snapshot.preferences.timeZone

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <Row term="When">
          {formatDayHeading(item.occurrence.startDate)} · {itemTimeText(item, zone)}
          {repeat && <span className="block text-sm text-ink-muted">{repeat}</span>}
        </Row>
        <Common item={item} />
        <Row term="Type">Fixed event{event.busy ? '' : ' · shown as free'}</Row>
        {event.location !== undefined && <Row term="Location">{event.location}</Row>}
        {event.tags.length > 0 && <Row term="Tags">{event.tags.join(', ')}</Row>}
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

function BlockBody({ item, onDone, onMoveBlock }: { item: BlockAgendaItem; onDone: () => void; onMoveBlock: (item: BlockAgendaItem, mode?: MoveMode) => void }) {
  const snapshot = useAppSnapshot()
  const editor = useEventEditor()
  const runUndoable = useUndoableCommand()
  const zone = snapshot.preferences.timeZone
  const task = snapshot.flexibleTasks.find((t) => t.id === item.taskId) ?? item.task
  const progress = taskProgress(snapshot, task.id)
  const status = taskStatus(task, progress)
  const conflicts = useBlockConflicts().get(item.blockId)

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <Row term="When">
          {formatDayHeading(localDateOf(item.start, zone))} · {itemTimeText(item, zone)}
        </Row>
        <Row term="Type">
          Flexible task · block {item.blockIndex} of {item.blockCount}
        </Row>
        <Row term="Deadline">
          <span>
            Due {formatShortDate(localDateOf(task.deadline, zone))} at {formatTime(task.deadline, zone)}
          </span>
        </Row>
        <Row term="Progress">
          <span className="block">{scheduledText(progress.scheduledMinutes, task.durationMinutes)}</span>
          <span className="block">{progress.remainingMinutes > 0 ? `${formatMinutes(progress.remainingMinutes)} left` : 'Fully scheduled'}</span>
        </Row>
        <Row term="Status">
          <span>{TASK_STATUS_LABEL[status]}</span>
        </Row>
        <Common item={item} />
        {task.location !== undefined && <Row term="Location">{task.location}</Row>}
      </dl>
      {task.description !== undefined && <p className="whitespace-pre-line">{task.description}</p>}
      {conflicts && (
        <ConflictNotice
          items={conflicts}
          timeZone={zone}
          onFindNewTime={() => {
            onDone()
            onMoveBlock(item, 'find')
          }}
        />
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          variant="primary"
          onClick={() => {
            onDone()
            onMoveBlock(item)
          }}
        >
          Move block
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onDone()
            void runUndoable(cancelBlock(item.blockId), `Cancelled a block of ${task.title}`)
          }}
        >
          Cancel block
        </Button>
        <Button
          onClick={() => {
            onDone()
            editor.openEditTask(task.id)
          }}
        >
          Open task
        </Button>
      </div>
    </div>
  )
}
