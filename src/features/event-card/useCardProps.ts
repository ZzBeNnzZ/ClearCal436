import type { AgendaItem } from '../../core/agenda/agenda'
import { formatMinutes, TASK_STATUS_LABEL, taskProgress, taskStatus } from '../../core/schedule/taskStatus'
import { useAppSnapshot } from '../../state/hooks'
import { useBlockConflicts } from '../scheduling'
import type { EventCardProps } from './EventCard'

/** One way to build card props for every view, so cards look and read the same everywhere (SPEC §9.2 reuse). */
export function useCardProps(onOpen: EventCardProps['onOpen']): (item: AgendaItem) => EventCardProps {
  const snapshot = useAppSnapshot()
  const conflicts = useBlockConflicts()
  return (item) => {
    let blockStatus: string | undefined
    if (item.kind === 'block') {
      const task = snapshot.flexibleTasks.find((t) => t.id === item.taskId) ?? item.task
      const progress = taskProgress(snapshot, task.id)
      const status = taskStatus(task, progress)
      blockStatus = status === 'partial' ? `${TASK_STATUS_LABEL[status]} · ${formatMinutes(progress.remainingMinutes)} left` : TASK_STATUS_LABEL[status]
    }
    return {
      item,
      category: snapshot.categories.find((c) => c.id === item.categoryId),
      calendarName: snapshot.calendars.find((c) => c.id === item.calendarId)?.name ?? 'Unknown',
      density: snapshot.preferences.density,
      timeZone: snapshot.preferences.timeZone,
      onOpen,
      conflictWith: item.kind === 'block' ? conflicts.get(item.blockId)?.map((c) => c.title) : undefined,
      blockStatus,
    }
  }
}
