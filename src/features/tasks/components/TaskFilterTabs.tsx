import { SegmentedControl } from '../../../shared/ui/SegmentedControl'
import type { TaskListItem } from '../tasks.selectors'

const LABELS = { unscheduled: 'Unscheduled', scheduled: 'Scheduled', completed: 'Completed', all: 'All' }
export type TaskFilter = keyof typeof LABELS

export function TaskFilterTabs({ rows, value, onChange }: { rows: TaskListItem[]; value: TaskFilter; onChange: (filter: TaskFilter) => void }) {
  const counts = { unscheduled: 0, scheduled: 0, completed: 0, all: rows.length }
  for (const row of rows) counts[row.filter]++
  const options = (Object.keys(LABELS) as TaskFilter[]).map((filter) => ({
    value: filter, label: `${LABELS[filter]} (${counts[filter]})`,
  }))
  return <SegmentedControl legend="Show" options={options} value={value} onChange={onChange} />
}
