import type { AppSnapshot, CalendarSource, CommonItem, FlexibleTask, Id, ISOInstant, TaskBlock } from '../model/types'
import { expandEvent, type Occurrence, type Range } from '../recurrence/expand'
import { compareBlocks } from '../schedule/taskStatus'
import { overlaps } from '../time/intervals'

interface AgendaItemBase extends Pick<CommonItem, 'id' | 'calendarId' | 'categoryId' | 'title' | 'priority'> {
  start: ISOInstant
  end: ISOInstant
  busy: boolean
  source: CalendarSource
}

export interface EventAgendaItem extends AgendaItemBase {
  kind: 'event'
  allDay: boolean
  occurrence: Occurrence
}

export interface BlockAgendaItem extends AgendaItemBase {
  kind: 'block'
  allDay: false
  task: FlexibleTask
  taskId: Id
  blockId: Id
  /** One-based position among all of the task's blocks, including blocks outside the query. */
  blockIndex: number
  blockCount: number
}

export type AgendaItem = EventAgendaItem | BlockAgendaItem

function byTime(a: AgendaItem, b: AgendaItem): number {
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1
  return Date.parse(a.start) - Date.parse(b.start) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id)
}

/** Like `agendaItems`, plus the ids of events whose expansion hit the occurrence limit (so items may be missing). */
export function expandAgenda(s: AppSnapshot, range: Range, opts: { maxOccurrences?: number } = {}): { items: AgendaItem[]; truncatedEventIds: Id[] } {
  const sources = new Map(s.calendars.map((c) => [c.id, c.source]))
  const items: AgendaItem[] = []
  const truncatedEventIds: Id[] = []
  for (const fixed of s.fixedEvents) {
    const expanded = expandEvent(fixed, s.recurrenceExceptions, range, opts.maxOccurrences)
    if (expanded.truncated) truncatedEventIds.push(fixed.id)
    for (const occurrence of expanded.occurrences) {
      const { calendarId, categoryId, title, priority, busy } = occurrence.event
      items.push({
        kind: 'event', id: occurrence.eventId + '|' + occurrence.key, occurrence,
        calendarId, categoryId, title, priority, busy, allDay: occurrence.allDay,
        start: occurrence.start, end: occurrence.end, source: sources.get(calendarId) ?? 'local',
      })
    }
  }

  const interval = { start: Date.parse(range.start), end: Date.parse(range.end) }
  const blocksByTask = new Map<Id, TaskBlock[]>()
  for (const block of s.taskBlocks) {
    const list = blocksByTask.get(block.taskId)
    if (list) list.push(block)
    else blocksByTask.set(block.taskId, [block])
  }
  for (const task of s.flexibleTasks) {
    const blocks = blocksByTask.get(task.id)
    if (!blocks) continue
    blocks.sort(compareBlocks).forEach((block, index) => {
      if (!overlaps(interval, { start: Date.parse(block.start), end: Date.parse(block.end) })) return
      items.push({
        kind: 'block', id: 'block|' + block.id, blockId: block.id, taskId: task.id, task,
        blockIndex: index + 1, blockCount: blocks.length, start: block.start, end: block.end,
        calendarId: task.calendarId, categoryId: task.categoryId, title: task.title, priority: task.priority,
        allDay: false, busy: true, source: sources.get(task.calendarId) ?? 'local',
      })
    })
  }
  return { items: items.sort(byTime), truncatedEventIds }
}

/** Expand fixed occurrences and join accepted blocks to their task before applying display filters. */
export function agendaItems(s: AppSnapshot, range: Range): AgendaItem[] {
  return expandAgenda(s, range).items
}
