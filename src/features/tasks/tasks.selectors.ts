import type { AppSnapshot } from '../../core/model/types'
import { sortTasks, taskProgress, taskStatus } from '../../core/schedule/taskStatus'

export function selectTaskRows(snapshot: AppSnapshot) {
  return sortTasks(snapshot.flexibleTasks).map((task) => {
    const progress = taskProgress(snapshot, task.id)
    const status = taskStatus(task, progress)
    return { task, progress, status, filter: status === 'partial' ? 'unscheduled' : status }
  })
}
export type TaskListItem = ReturnType<typeof selectTaskRows>[number]
