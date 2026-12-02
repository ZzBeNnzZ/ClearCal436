import { AlarmClock, ListTodo } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'
import { PRIORITY_LABEL } from '../../../core/agenda/describe'
import { formatMinutes, isOverdue, TASK_STATUS_LABEL } from '../../../core/schedule/taskStatus'
import { completeTask, deleteTask, reopenTask } from '../../../core/services/tasks'
import { localDateOf } from '../../../core/time/dates'
import { formatShortDate, formatTime, formatTimeRange } from '../../../core/time/format'
import { Button } from '../../../shared/ui/Button'
import { categoryInk } from '../../../shared/styles/categoryInk'
import { CategoryIcon } from '../../../shared/ui/CategoryIcon'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog'
import { useAppSnapshot, useNow } from '../../../state/hooks'
import { useEventEditor } from '../../event-editor'
import { BlockDialog, ConflictNotice, FindTimesDialog, useBlockConflicts } from '../../scheduling'
import { useUndoableCommand } from '../hooks/useUndoableCommand'
import type { TaskListItem } from '../tasks.selectors'

export function TaskRow({ row }: { row: TaskListItem }) {
  const { task, progress, status } = row
  const snapshot = useAppSnapshot()
  const now = useNow()
  const editor = useEventEditor()
  const run = useUndoableCommand()
  const titleId = useId()
  const [dialog, setDialog] = useState<'delete' | 'block' | 'find' | null>(null)
  const [reschedulingId, setReschedulingId] = useState<string | null>(null)
  const conflicts = useBlockConflicts()
  const zone = snapshot.preferences.timeZone
  const category = snapshot.categories.find((c) => c.id === task.categoryId)
  const completed = status === 'completed'

  async function remove() {
    if (await run(deleteTask(task.id), `Deleted ${task.title}`)) setDialog(null)
  }

  return (
    <li aria-labelledby={titleId} className="rounded-xl border border-line bg-card p-4">
      <h3 id={titleId} className="break-words text-lg font-semibold">{task.title}</h3>
      <p className="my-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1"><ListTodo aria-hidden="true" size={18} /> Flexible task</span>
        <span className="inline-flex items-center gap-1">
          <CategoryIcon name={category?.icon ?? 'Calendar'} size={18} style={{ color: category ? categoryInk(category.color) : undefined }} />{category?.name ?? 'Other'}
        </span>
        <span>{PRIORITY_LABEL[task.priority] ?? 'Unlisted priority'}</span>
      </p>
      <p>{formatMinutes(task.durationMinutes)} · {formatMinutes(progress.remainingMinutes)} {completed ? 'unscheduled' : 'left'}</p>
      <p>Due {formatShortDate(localDateOf(task.deadline, zone))}, {formatTime(task.deadline, zone)}</p>
      <p className="flex flex-wrap items-center gap-3 font-medium">
        {TASK_STATUS_LABEL[status]}
        {isOverdue(task, now) && <span className="inline-flex items-center gap-1 text-danger"><AlarmClock size={18} aria-hidden="true" />Overdue</span>}
      </p>
      {progress.blocks.some((b) => conflicts.has(b.id)) && (
        <ul aria-label="Conflicts" className="my-2 flex flex-col gap-2">
          {progress.blocks.map((block) => {
            const hits = conflicts.get(block.id)
            if (!hits) return null
            return (
              <li key={block.id}>
                <ConflictNotice
                  items={hits}
                  timeZone={zone}
                  blockLabel={`${formatShortDate(localDateOf(block.start, zone))}, ${formatTimeRange(block.start, block.end, zone)}`}
                  onFindNewTime={() => { setReschedulingId(block.id) }}
                />
              </li>
            )
          })}
        </ul>
      )}
      {progress.blocks.length > 0 && (
        <details className="mt-1">
          <summary className="w-fit cursor-pointer py-2">Scheduled blocks ({progress.blocks.length})</summary>
          <ul>{progress.blocks.map((block) => {
            const startDate = localDateOf(block.start, zone)
            const endDate = localDateOf(block.end, zone)
            return <li key={block.id}><Link className="inline-block py-1 text-accent underline" to={`/today?date=${startDate}`}>
              {formatShortDate(startDate)}, {formatTimeRange(block.start, block.end, zone)}{endDate !== startDate && ` (ends ${formatShortDate(endDate)})`}
            </Link></li>
          })}</ul>
        </details>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => { editor.openEditTask(task.id) }}>Edit</Button>
        {!completed && progress.remainingMinutes > 0 && <Button onClick={() => { setDialog('find') }}>Find times</Button>}
        {!completed && <Button onClick={() => { setDialog('block') }}>Add time manually</Button>}
        <Button onClick={() => void run(completed ? reopenTask(task.id) : completeTask(task.id, now.toISOString()), `Marked ${task.title} ${completed ? 'not complete' : 'complete'}`)}>
          {completed ? 'Mark not complete' : 'Mark complete'}
        </Button>
        <Button variant="quiet" onClick={() => { if (progress.blocks.length) setDialog('delete'); else void remove() }}>Delete</Button>
      </div>
      {dialog === 'block' && <BlockDialog taskId={task.id} onClose={() => { setDialog(null) }} />}
      {reschedulingId && (
        <FindTimesDialog taskId={task.id} blockId={reschedulingId} onClose={() => { setReschedulingId(null) }} />
      )}
      {dialog === 'find' && (
        <FindTimesDialog taskId={task.id} onClose={() => { setDialog(null) }} onEditTask={() => { setDialog(null); editor.openEditTask(task.id) }} />
      )}
      <ConfirmDialog open={dialog === 'delete'} destructive title={`Delete ${task.title}?`}
        message="This also removes the task’s scheduled blocks. You can undo this after deleting."
        confirmLabel="Delete task" onConfirm={() => void remove()} onCancel={() => { setDialog(null) }} />
    </li>
  )
}
