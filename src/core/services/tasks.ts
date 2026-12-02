import { z } from 'zod'
import type { AppSnapshot, FlexibleTask, Id, ISOInstant, LocalDate, LocalTime, Priority, TimeWindow } from '../model/types'
import { isValidLocalDate } from '../time/calendarGrid'
import { addDaysToLocalDate, instantFromLocal, localDateOf, localTimeOf } from '../time/dates'
import { durationMinutes } from '../time/intervals'
import type { SnapshotCommand } from './command'
import { validateWindows } from './preferences'
import { err, ok } from './result'

export interface TaskDraft {
  title: string
  calendarId: Id
  categoryId: Id
  priority: Priority
  durationHours: number
  durationMinutes: number
  deadlineDate: LocalDate
  deadlineTime: LocalTime
  earliestDate: LocalDate
  earliestTime: LocalTime
  usePreferredWindows: boolean
  preferredWindows: TimeWindow[]
  allowSplit: boolean
  location: string
  description: string
  tags: string[]
}

interface TaskContext {
  id: Id
  now: ISOInstant
  timeZone: string
  reviewedRevision?: number
}

export function emptyTaskDraft(today: LocalDate, s: AppSnapshot): TaskDraft {
  const calendar = s.calendars.find((c) => s.preferences.visibleCalendarIds.includes(c.id)) ?? s.calendars[0]
  return {
    title: '', calendarId: calendar?.id ?? '', categoryId: calendar?.categoryId ?? 'cat-other', priority: 'unlisted',
    durationHours: 1, durationMinutes: 0, deadlineDate: addDaysToLocalDate(today, 1), deadlineTime: '17:00',
    earliestDate: '', earliestTime: '', usePreferredWindows: false, preferredWindows: s.preferences.schedulingWindows,
    allowSplit: false, location: '', description: '', tags: [],
  }
}

export function taskDraftFrom(task: FlexibleTask, zone: string): TaskDraft {
  return {
    title: task.title, calendarId: task.calendarId, categoryId: task.categoryId, priority: task.priority,
    durationHours: Math.floor(task.durationMinutes / 60), durationMinutes: task.durationMinutes % 60,
    deadlineDate: localDateOf(task.deadline, zone), deadlineTime: localTimeOf(task.deadline, zone),
    earliestDate: task.earliestStart ? localDateOf(task.earliestStart, zone) : '',
    earliestTime: task.earliestStart ? localTimeOf(task.earliestStart, zone) : '',
    usePreferredWindows: task.preferredWindows !== undefined, preferredWindows: task.preferredWindows ?? [],
    allowSplit: task.allowSplit, location: task.location ?? '', description: task.description ?? '', tags: task.tags,
  }
}

export const totalTaskMinutes = (d: TaskDraft) => d.durationHours * 60 + d.durationMinutes
const minutesInput = z.number().int().nonnegative()
const wallTime = z.iso.time({ precision: -1 })

export function validateTaskDraft(d: TaskDraft, s: AppSnapshot, now: Date, mode: 'create' | 'edit', zone = s.preferences.timeZone): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!d.title.trim()) errors.title = 'Enter a title'
  if (!s.calendars.some((c) => c.id === d.calendarId)) errors.calendarId = 'Choose a calendar'
  if (!s.categories.some((c) => c.id === d.categoryId)) errors.categoryId = 'Choose a category'
  if (!minutesInput.safeParse(d.durationHours).success) errors.durationHours = 'Enter whole hours of zero or more'
  if (!minutesInput.safeParse(d.durationMinutes).success) errors.durationMinutes = 'Enter whole minutes of zero or more'
  if (!errors.durationHours && !errors.durationMinutes) {
    if (totalTaskMinutes(d) < 1) errors.durationMinutes = 'Enter a duration of at least 1 minute'
    if (totalTaskMinutes(d) > 10_080) errors.durationMinutes = 'Duration can be at most 7 days'
  }
  if (!isValidLocalDate(d.deadlineDate)) errors.deadlineDate = 'Enter a valid deadline date'
  if (!wallTime.safeParse(d.deadlineTime).success) errors.deadlineTime = 'Enter a valid deadline time'
  const deadline = errors.deadlineDate || errors.deadlineTime ? null : instantFromLocal(d.deadlineDate, d.deadlineTime, zone)
  if (mode === 'create' && deadline && Date.parse(deadline) <= now.getTime()) errors.deadlineDate = 'Choose a deadline in the future'
  if (d.earliestDate || d.earliestTime) {
    if (!isValidLocalDate(d.earliestDate)) errors.earliestDate = 'Enter a valid earliest start date'
    if (!wallTime.safeParse(d.earliestTime).success) errors.earliestTime = 'Enter a valid earliest start time'
    if (!errors.earliestDate && !errors.earliestTime && deadline && instantFromLocal(d.earliestDate, d.earliestTime, zone) >= deadline) {
      errors.earliestTime = 'Earliest start must be before the deadline'
    }
  }
  if (d.usePreferredWindows) {
    for (const [field, message] of Object.entries(validateWindows(d.preferredWindows))) errors[`preferredWindows.${field}`] = message
  }
  return errors
}

function buildTask(d: TaskDraft, ctx: TaskContext, previous?: FlexibleTask): FlexibleTask {
  const zone = ctx.timeZone
  // Preserve the chosen instant when an existing wall time is ambiguous at the end of DST.
  function instant(date: LocalDate, time: LocalTime, original?: ISOInstant) {
    return original && date === localDateOf(original, zone) && time === localTimeOf(original, zone) ? original : instantFromLocal(date, time, zone)
  }
  return {
    id: previous?.id ?? ctx.id, type: 'flexible', title: d.title.trim(), calendarId: d.calendarId, categoryId: d.categoryId,
    priority: d.priority, durationMinutes: totalTaskMinutes(d), deadline: instant(d.deadlineDate, d.deadlineTime, previous?.deadline),
    allowSplit: d.allowSplit, tags: d.tags.map((tag) => tag.trim()).filter(Boolean),
    createdAt: previous?.createdAt ?? ctx.now, updatedAt: ctx.now,
    ...(d.location.trim() && { location: d.location.trim() }),
    ...(d.description.trim() && { description: d.description.trim() }),
    ...(d.earliestDate && { earliestStart: instant(d.earliestDate, d.earliestTime, previous?.earliestStart) }),
    ...(d.usePreferredWindows && { preferredWindows: d.preferredWindows }),
    ...(previous?.completedAt && { completedAt: previous.completedAt }),
  }
}

function issues(d: TaskDraft, s: AppSnapshot, ctx: TaskContext, mode: 'create' | 'edit') {
  return Object.entries(validateTaskDraft(d, s, new Date(ctx.now), mode, ctx.timeZone)).map(([path, message]) => ({ path, message }))
}

export function createTask(d: TaskDraft, ctx: TaskContext): SnapshotCommand {
  return (s) => {
    const invalid = issues(d, s, ctx, 'create')
    if (invalid.length) return err(invalid)
    if (s.flexibleTasks.some((t) => t.id === ctx.id)) return err([{ path: 'id', message: 'This task already exists.' }])
    return ok({ ...s, flexibleTasks: [...s.flexibleTasks, buildTask(d, ctx)] })
  }
}

const missingTask = () => err([{ path: 'id', message: 'This task no longer exists.' }])
const chooseBlocks = (message: string) => err([{ path: 'blocks', code: 'choose-blocks', message }])

export function updateTask(id: Id, d: TaskDraft, ctx: TaskContext, keepBlockIds?: Id[]): SnapshotCommand {
  return (s) => {
    const previous = s.flexibleTasks.find((t) => t.id === id)
    if (!previous) return missingTask()
    const invalid = issues(d, s, ctx, 'edit')
    if (invalid.length) return err(invalid)
    const next = buildTask(d, ctx, previous)
    const blocks = s.taskBlocks.filter((b) => b.taskId === id)
    const needsReview = blocks.length > 0 && (next.durationMinutes !== previous.durationMinutes || Date.parse(next.deadline) !== Date.parse(previous.deadline))
    if (needsReview && !keepBlockIds) return chooseBlocks('Choose which scheduled blocks to keep.')
    let taskBlocks = s.taskBlocks
    if (keepBlockIds) {
      if ((ctx.reviewedRevision !== undefined && ctx.reviewedRevision !== s.revision) || keepBlockIds.some((key) => !blocks.some((b) => b.id === key))) {
        return chooseBlocks('Your schedule changed. Review the blocks again.')
      }
      const keep = new Set(keepBlockIds)
      const retained = blocks.filter((b) => keep.has(b.id))
      const minutes = retained.reduce((total, b) => total + durationMinutes({ start: Date.parse(b.start), end: Date.parse(b.end) }), 0)
      if (minutes > next.durationMinutes) return chooseBlocks('Remove blocks until the kept time fits the task duration.')
      taskBlocks = taskBlocks.filter((b) => b.taskId !== id || keep.has(b.id))
    }
    return ok({ ...s, flexibleTasks: s.flexibleTasks.map((t) => t.id === id ? next : t), taskBlocks })
  }
}

export function deleteTask(id: Id): SnapshotCommand {
  return (s) => s.flexibleTasks.some((t) => t.id === id)
    ? ok({ ...s, flexibleTasks: s.flexibleTasks.filter((t) => t.id !== id), taskBlocks: s.taskBlocks.filter((b) => b.taskId !== id) })
    : missingTask()
}

export function completeTask(id: Id, now: ISOInstant): SnapshotCommand {
  return (s) => s.flexibleTasks.some((t) => t.id === id)
    ? ok({ ...s, flexibleTasks: s.flexibleTasks.map((t) => t.id === id ? { ...t, completedAt: now, updatedAt: now } : t) })
    : missingTask()
}

export function reopenTask(id: Id): SnapshotCommand {
  return (s) => {
    if (!s.flexibleTasks.some((t) => t.id === id)) return missingTask()
    return ok({ ...s, flexibleTasks: s.flexibleTasks.map((t) => {
      if (t.id !== id) return t
      const reopened = { ...t }
      delete reopened.completedAt
      return reopened
    }) })
  }
}

/** "Allow splitting" from a no-plan explanation (SPEC §4.4); keeps every other field and block. */
export function allowTaskSplit(id: Id, now: ISOInstant): SnapshotCommand {
  return (s) => s.flexibleTasks.some((t) => t.id === id)
    ? ok({ ...s, flexibleTasks: s.flexibleTasks.map((t) => t.id === id ? { ...t, allowSplit: true, updatedAt: now } : t) })
    : missingTask()
}
