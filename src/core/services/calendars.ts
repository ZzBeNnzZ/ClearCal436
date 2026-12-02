import type { AppSnapshot, Id } from '../model/types'
import type { SnapshotCommand } from './command'
import { err, ok } from './result'

export type DeleteCalendarMode = { kind: 'move'; targetCalendarId: Id } | { kind: 'delete-items' }

const MAX_NAME = 60

function nameProblem(s: AppSnapshot, name: string, ignoreId: Id | null): string | null {
  const trimmed = name.trim()
  if (trimmed === '') return 'Enter a calendar name'
  if (trimmed.length > MAX_NAME) return `Use ${String(MAX_NAME)} characters or fewer`
  const taken = s.calendars.some((c) => c.id !== ignoreId && c.name.trim().toLowerCase() === trimmed.toLowerCase())
  return taken ? 'A calendar with this name already exists' : null
}

const fail = (path: string, message: string) => err([{ path, message }])

export function createCalendar(name: string, categoryId: Id, id: Id): SnapshotCommand {
  return (s) => {
    const problem = nameProblem(s, name, null)
    if (problem) return fail('name', problem)
    if (!s.categories.some((c) => c.id === categoryId)) return fail('categoryId', 'Choose a category')
    return ok({
      ...s,
      calendars: [...s.calendars, { id, name: name.trim(), categoryId, source: 'local' }],
      preferences: { ...s.preferences, visibleCalendarIds: [...s.preferences.visibleCalendarIds, id] },
    })
  }
}

export function renameCalendar(id: Id, name: string): SnapshotCommand {
  return (s) => {
    if (!s.calendars.some((c) => c.id === id)) return fail('id', 'This calendar no longer exists.')
    const problem = nameProblem(s, name, id)
    if (problem) return fail('name', problem)
    return ok({ ...s, calendars: s.calendars.map((c) => (c.id === id ? { ...c, name: name.trim() } : c)) })
  }
}

/** Changes the default category for new items only; existing items keep their own category (§14.4 #2). */
export function setCalendarCategory(id: Id, categoryId: Id): SnapshotCommand {
  return (s) => {
    if (!s.calendars.some((c) => c.id === id)) return fail('id', 'This calendar no longer exists.')
    if (!s.categories.some((c) => c.id === categoryId)) return fail('categoryId', 'Choose a category')
    return ok({ ...s, calendars: s.calendars.map((c) => (c.id === id ? { ...c, categoryId } : c)) })
  }
}

/** Display only: hidden calendars still block scheduling (SPEC §4.2). */
export function setCalendarVisible(id: Id, visible: boolean): SnapshotCommand {
  return (s) => {
    if (!s.calendars.some((c) => c.id === id)) return fail('id', 'This calendar no longer exists.')
    const others = s.preferences.visibleCalendarIds.filter((v) => v !== id)
    return ok({ ...s, preferences: { ...s.preferences, visibleCalendarIds: visible ? [...others, id] : others } })
  }
}

/** Show or hide every calendar as one atomic change. Display only, like `setCalendarVisible`. */
export function setAllCalendarsVisible(visible: boolean): SnapshotCommand {
  return (s) => ok({ ...s, preferences: { ...s.preferences, visibleCalendarIds: visible ? s.calendars.map((c) => c.id) : [] } })
}

export function calendarItemCount(s: AppSnapshot, id: Id): number {
  return s.fixedEvents.filter((e) => e.calendarId === id).length + s.flexibleTasks.filter((t) => t.calendarId === id).length
}

/** Atomic delete covering events, their exceptions, tasks and their blocks (FR-004). */
export function deleteCalendar(id: Id, mode: DeleteCalendarMode): SnapshotCommand {
  return (s) => {
    if (!s.calendars.some((c) => c.id === id)) return fail('id', 'This calendar no longer exists.')
    const visibleCalendarIds = s.preferences.visibleCalendarIds.filter((v) => v !== id)
    const calendars = s.calendars.filter((c) => c.id !== id)

    if (mode.kind === 'move') {
      if (mode.targetCalendarId === id || !calendars.some((c) => c.id === mode.targetCalendarId)) {
        return fail('targetCalendarId', 'Choose another calendar to move the items to')
      }
      const move = <T extends { calendarId: Id }>(item: T): T => (item.calendarId === id ? { ...item, calendarId: mode.targetCalendarId } : item)
      return ok({
        ...s,
        calendars,
        fixedEvents: s.fixedEvents.map(move),
        flexibleTasks: s.flexibleTasks.map(move),
        preferences: { ...s.preferences, visibleCalendarIds },
      })
    }

    const removedEvents = new Set(s.fixedEvents.filter((e) => e.calendarId === id).map((e) => e.id))
    const removedTasks = new Set(s.flexibleTasks.filter((t) => t.calendarId === id).map((t) => t.id))
    return ok({
      ...s,
      calendars,
      fixedEvents: s.fixedEvents.filter((e) => !removedEvents.has(e.id)),
      recurrenceExceptions: s.recurrenceExceptions.filter((x) => !removedEvents.has(x.eventId)),
      flexibleTasks: s.flexibleTasks.filter((t) => !removedTasks.has(t.id)),
      taskBlocks: s.taskBlocks.filter((b) => !removedTasks.has(b.taskId)),
      preferences: { ...s.preferences, visibleCalendarIds },
    })
  }
}
