import type { AppSnapshot, FlexibleTask, Id, ISOInstant, Priority, TaskBlock } from '../model/types'
import { durationMinutes } from '../time/intervals'

export type TaskStatus = 'unscheduled' | 'partial' | 'scheduled' | 'completed'
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  unscheduled: 'Unscheduled',
  partial: 'Partly scheduled',
  scheduled: 'Scheduled',
  completed: 'Completed',
}

export function compareBlocks(a: TaskBlock, b: TaskBlock): number {
  return Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id)
}

export function taskProgress(s: AppSnapshot, taskId: Id) {
  const blocks = s.taskBlocks.filter((b) => b.taskId === taskId).sort(compareBlocks)
  const task = s.flexibleTasks.find((t) => t.id === taskId)
  const scheduledMinutes = blocks.reduce((sum, b) => sum + durationMinutes({ start: Date.parse(b.start), end: Date.parse(b.end) }), 0)
  return { blocks, scheduledMinutes, remainingMinutes: Math.max(0, (task?.durationMinutes ?? 0) - scheduledMinutes) }
}

export function taskStatus(task: FlexibleTask, progress: { scheduledMinutes: number }): TaskStatus {
  if (task.completedAt !== undefined) return 'completed'
  if (progress.scheduledMinutes >= task.durationMinutes) return 'scheduled'
  return progress.scheduledMinutes > 0 ? 'partial' : 'unscheduled'
}

export function isOverdue(task: FlexibleTask, now: Date | ISOInstant): boolean {
  return task.completedAt === undefined && Date.parse(task.deadline) <= (typeof now === 'string' ? Date.parse(now) : now.getTime())
}

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2, unlisted: 3 }

export function sortTasks(tasks: readonly FlexibleTask[], _snapshot?: AppSnapshot): FlexibleTask[] {
  return [...tasks].sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline)
    || PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
    || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
}

export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  const parts = []
  if (hours) parts.push(String(hours) + (hours === 1 ? ' hour' : ' hours'))
  if (remainder || !hours) parts.push(String(remainder) + (remainder === 1 ? ' minute' : ' minutes'))
  return parts.join(' ')
}
