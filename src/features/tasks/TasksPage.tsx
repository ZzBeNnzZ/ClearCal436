import { CalendarClock, Plus } from 'lucide-react'
import { useId, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '../../shared/ui/Button'
import { PageHeading } from '../../shared/ui/PageHeading'
import { useAppSnapshot, useNow } from '../../state/hooks'
import { useEventEditor } from '../event-editor'
import { ScheduleDialog, schedulable } from '../scheduling'
import { TaskFilterTabs, type TaskFilter } from './components/TaskFilterTabs'
import { TaskRow } from './components/TaskRow'
import { selectTaskRows } from './tasks.selectors'

const EMPTY = {
  unscheduled: 'No unscheduled tasks. Everything has a time.',
  scheduled: 'No fully scheduled tasks.',
  completed: 'No completed tasks.',
  all: 'No flexible tasks yet.',
}

export function TasksPage() {
  const snapshot = useAppSnapshot()
  const editor = useEventEditor()
  const now = useNow()
  const [scheduling, setScheduling] = useState(false)
  const reasonId = useId()
  const info = schedulable(snapshot, now)
  const [params, setParams] = useSearchParams()
  const requested = params.get('show')
  const filter: TaskFilter = requested === 'all' || requested === 'scheduled' || requested === 'completed' ? requested : 'unscheduled'
  const rows = selectTaskRows(snapshot)
  const visible = rows.filter((row) => filter === 'all' || row.filter === filter)
  const add = () => { editor.openCreate({ type: 'flexible' }) }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <PageHeading title="Tasks" />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={!info.canGenerate} aria-describedby={info.reason ? reasonId : undefined} onClick={() => { setScheduling(true) }}>
            <CalendarClock size={18} aria-hidden="true" />Generate schedules
          </Button>
          <Button onClick={add}><Plus size={18} aria-hidden="true" />Flexible task</Button>
        </div>
      </div>
      {info.reason && <p id={reasonId} className="-mt-2 mb-4 text-ink-muted">{info.reason}</p>}
      <TaskFilterTabs value={filter} rows={rows} onChange={(show) => { setParams({ show }) }} />
      <h2 className="sr-only">Task list</h2>
      {visible.length > 0 ? (
        <ul className="mt-4 grid gap-3">{visible.map((row) => <TaskRow key={row.task.id} row={row} />)}</ul>
      ) : (
        <div className="mt-4 rounded-xl border border-line bg-card p-4">
          <p className="mb-2">{rows.length ? EMPTY[filter] : EMPTY.all}</p>
          <Button onClick={add}>Add a flexible task</Button>
        </div>
      )}
      {scheduling && <ScheduleDialog onClose={() => { setScheduling(false) }} />}
    </>
  )
}
