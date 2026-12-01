import { z } from 'zod'
import type { AgendaItem } from '../agenda/agenda'
import type { AppSnapshot, Id, ISOInstant, TaskBlock } from '../model/types'
import { busyItems } from '../schedule/busy'
import { taskProgress } from '../schedule/taskStatus'
import { fitsWindows } from '../schedule/windows'
import { durationMinutes, overlaps } from '../time/intervals'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

export type BlockWarning =
  | { kind: 'overlap'; with: AgendaItem[] }
  | { kind: 'after-deadline' | 'before-earliest' | 'outside-window' | 'in-past' }
  | { kind: 'exceeds-duration'; overByMinutes: number }

interface BlockContext {
  now: ISOInstant
  /** Only set when the user explicitly accepts the warnings displayed for this revision. */
  acknowledgedRevision?: number
}

const instant = z.iso.datetime()
const intervalOf = (block: {start: string; end: string}) => ({ start: Date.parse(block.start), end: Date.parse(block.end) })

export function blockWarnings(s: AppSnapshot, taskId: Id, start: ISOInstant, end: ISOInstant, now: ISOInstant, ignoreBlockId?: Id): BlockWarning[] {
  const warnings: BlockWarning[] = []
  const task = s.flexibleTasks.find((t) => t.id === taskId)
  const interval = intervalOf({ start, end })
  if (!task || !(interval.end > interval.start)) return warnings
  const conflicts = busyItems(s, { start, end }, { excludeTaskId: taskId })
  if (conflicts.length) warnings.push({ kind: 'overlap', with: conflicts })
  if (interval.end > Date.parse(task.deadline)) warnings.push({ kind: 'after-deadline' })
  if (task.earliestStart && interval.start < Date.parse(task.earliestStart)) warnings.push({ kind: 'before-earliest' })
  if (interval.start < Date.parse(now)) warnings.push({ kind: 'in-past' })
  if (!fitsWindows(task.preferredWindows ?? s.preferences.schedulingWindows, start, end, s.preferences.timeZone)) warnings.push({ kind: 'outside-window' })
  const progress = taskProgress(s, taskId)
  const moving = progress.blocks.find((b) => b.id === ignoreBlockId)
  const previousMinutes = moving ? durationMinutes(intervalOf(moving)) : 0
  const overByMinutes = progress.scheduledMinutes - previousMinutes + durationMinutes(interval) - task.durationMinutes
  if (overByMinutes > 0) warnings.push({ kind: 'exceeds-duration', overByMinutes })
  return warnings
}

function issue(path: string, message: string) {
  return err([{ path, message }])
}

function saveBlock(s: AppSnapshot, block: TaskBlock, moving: boolean, ctx: BlockContext): ReturnType<SnapshotCommand> {
  const task = s.flexibleTasks.find((t) => t.id === block.taskId)
  if (!task) return issue('task', 'This task is no longer available')
  if (task.completedAt) return issue('task', 'Reopen this task before scheduling time')
  if (!instant.safeParse(block.start).success || !instant.safeParse(block.end).success) return issue('date', 'Choose a valid date and time')
  const interval = intervalOf(block)
  if (interval.end <= interval.start) return issue('endTime', 'End time must be after start time')
  if (s.taskBlocks.some((b) => b.taskId === task.id && !(moving && b.id === block.id) && overlaps(intervalOf(b), interval))) {
    return issue('startTime', 'This overlaps another block of the same task')
  }
  const warnings = blockWarnings(s, task.id, block.start, block.end, ctx.now, moving ? block.id : undefined)
  if (warnings.length > 0 && ctx.acknowledgedRevision !== s.revision) {
    return issue('warnings', 'Review the warnings and choose Save anyway to keep this time')
  }
  const taskBlocks = moving ? s.taskBlocks.map((b) => b.id === block.id ? block : b) : [...s.taskBlocks, block]
  return ok({ ...s, taskBlocks })
}

export function addBlock(taskId: Id, start: ISOInstant, end: ISOInstant, id: Id, ctx: BlockContext): SnapshotCommand {
  return (s) => {
    if (s.taskBlocks.some((b) => b.id === id)) return issue('block', 'This block already exists')
    return saveBlock(s, { taskId, start, end, id }, false, ctx)
  }
}

export function moveBlock(blockId: Id, start: ISOInstant, end: ISOInstant, ctx: BlockContext): SnapshotCommand {
  return (s) => {
    const existing = s.taskBlocks.find((b) => b.id === blockId)
    if (!existing) return issue('block', 'This block is no longer available')
    return saveBlock(s, { ...existing, start, end }, true, ctx)
  }
}

export function cancelBlock(blockId: Id): SnapshotCommand {
  return (s) => {
    const taskBlocks = s.taskBlocks.filter((b) => b.id !== blockId)
    return taskBlocks.length === s.taskBlocks.length
      ? issue('block', 'This block is no longer available')
      : ok({ ...s, taskBlocks })
  }
}
