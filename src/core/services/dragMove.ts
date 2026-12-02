import type { AgendaItem } from '../agenda/items'
import { buildDayAgenda } from '../agenda/agenda'
import type { AppSnapshot, ISOInstant, LocalDate } from '../model/types'
import { busyItems } from '../schedule/busy'
import { localDateOf, localTimeOf } from '../time/dates'
import { formatTimeRange } from '../time/format'
import { blockWarnings, moveBlock, type BlockWarning } from './blocks'
import type { SnapshotCommand } from './command'
import { draftFromEvent, updateEvent } from './events'
import { err, ok, type Result } from './result'

/**
 * Moving one item on the Today timeline by drag and drop. Everything here is pure: it plans and validates the move
 * and returns an existing command (`updateEvent` for one occurrence or a one-off event, `moveBlock` for a task block),
 * so the store records one revision and one Undo. Nothing is moved silently: overlaps, past times, deadlines, earliest
 * starts and scheduling hours are refused with a reason instead of being accepted.
 */
const MIN = 60_000
const SLOT_STEP_MS = 30 * MIN
const GRID_MS = 15 * MIN
/** At most this many drop targets per free-time row, spread evenly over the row. */
export const MAX_SLOTS_PER_GAP = 8

export interface DropSlot {
  start: ISOInstant
  end: ISOInstant
}

/** Only timed items from local calendars can be dragged; all-day and imported items cannot. */
export function canDrag(item: AgendaItem): boolean {
  return !item.allDay && item.source === 'local'
}

/** The snapshot as if the item were not on the calendar, so its own time counts as free. */
function without(s: AppSnapshot, item: AgendaItem): AppSnapshot {
  if (item.kind === 'block') return { ...s, taskBlocks: s.taskBlocks.filter((b) => b.id !== item.blockId) }
  const { eventId, key } = item.occurrence
  const event = s.fixedEvents.find((e) => e.id === eventId)
  if (event?.recurrence) {
    const others = s.recurrenceExceptions.filter((x) => !(x.eventId === eventId && x.originalOccurrenceKey === key))
    return { ...s, recurrenceExceptions: [...others, { eventId, originalOccurrenceKey: key, cancelled: true }] }
  }
  return { ...s, fixedEvents: s.fixedEvents.filter((e) => e.id !== eventId) }
}

function warningText(w: BlockWarning, timeZone: string): string {
  switch (w.kind) {
    case 'overlap':
      return `it would overlap ${w.with.map((i) => `${i.title} (${formatTimeRange(i.start, i.end, timeZone)})`).join(' and ')}`
    case 'after-deadline':
      return 'it would end after the task’s deadline'
    case 'before-earliest':
      return 'it would start before the task’s earliest start'
    case 'outside-window':
      return 'it would be outside the task’s scheduling hours'
    case 'in-past':
      return 'it would start in the past'
    case 'exceeds-duration':
      return 'it would schedule more time than the task needs'
  }
}

/**
 * Plan a move of `item` to start at `start`, keeping its duration. Returns the command to run, or the reason it is
 * refused (a sentence fragment after "Can't move here:").
 */
export function planMove(s: AppSnapshot, item: AgendaItem, start: ISOInstant, now: Date): Result<{ command: SnapshotCommand; start: ISOInstant; end: ISOInstant }, string> {
  const zone = s.preferences.timeZone
  if (!canDrag(item)) return err(item.allDay ? 'all-day items cannot be dragged' : 'imported events are read-only')
  const startMs = Date.parse(start)
  const endMs = startMs + (Date.parse(item.end) - Date.parse(item.start))
  const end = new Date(endMs).toISOString()
  if (startMs === Date.parse(item.start)) return err('that is where it already is')
  if (startMs < now.getTime()) return err('it would start in the past')

  if (item.kind === 'block') {
    const warnings = blockWarnings(s, item.taskId, start, end, now.toISOString(), item.blockId)
    if (warnings.length > 0) return err(warnings.map((w) => warningText(w, zone)).join('; '))
    return ok({ command: moveBlock(item.blockId, start, end, { now: now.toISOString() }), start, end })
  }

  // Fixed events: never move onto busy time (hidden calendars included). The event's own time does not count.
  const others = busyItems(without(s, item), { start, end })
  if (others.length > 0) return err(warningText({ kind: 'overlap', with: others }, zone))
  const { eventId, key } = item.occurrence
  const event = s.fixedEvents.find((e) => e.id === eventId)
  if (!event) return err('this event no longer exists')
  const date = localDateOf(start, zone)
  const draft = {
    ...draftFromEvent(event, item.occurrence, zone),
    date,
    endDate: date,
    startTime: localTimeOf(start, zone),
    endTime: localTimeOf(end, zone),
    endsNextDay: localDateOf(end, zone) > date,
  }
  // A recurring event moves only this occurrence; the series and other occurrences stay where they are.
  const command = event.recurrence
    ? updateEvent(eventId, draft, 'occurrence', key, { id: eventId, now: now.toISOString(), timeZone: zone })
    : updateEvent(eventId, draft, 'series', null, { id: eventId, now: now.toISOString(), timeZone: zone })
  // Validate through the command itself, so the editor's rules apply unchanged.
  const tried = command(s)
  if (!tried.ok) return err(tried.error[0]?.message ?? 'the new time is not valid')
  return ok({ command, start, end })
}

/**
 * Drop targets for `item` on `date`, grouped by the free-time rows shown on the timeline. A slot is offered only if the
 * whole item fits in free time (its own current time counts as free) and `planMove` accepts it.
 */
export function dropSlots(s: AppSnapshot, date: LocalDate, item: AgendaItem, now: Date): { gapStart: ISOInstant; gapEnd: ISOInstant; slots: DropSlot[] }[] {
  const shown = buildDayAgenda(s, date).freeGaps
  const open = buildDayAgenda(without(s, item), date).freeGaps.map((g) => ({ start: Date.parse(g.start), end: Date.parse(g.end) }))
  const duration = Date.parse(item.end) - Date.parse(item.start)
  return shown.map((gap) => {
    const gs = Date.parse(gap.start)
    const ge = Date.parse(gap.end)
    const first = Math.ceil(Math.max(gs, now.getTime()) / GRID_MS) * GRID_MS
    const room = open.find((o) => o.start <= first && first < o.end)
    const latest = room ? Math.min(ge, room.end - duration) : -Infinity
    const span = latest - first
    const step = span <= 0 ? SLOT_STEP_MS : Math.max(SLOT_STEP_MS, Math.ceil(span / (MAX_SLOTS_PER_GAP - 1) / GRID_MS) * GRID_MS)
    const slots: DropSlot[] = []
    for (let t = first; t <= latest && t < ge && slots.length < MAX_SLOTS_PER_GAP; t += step) {
      const start = new Date(t).toISOString()
      const planned = planMove(s, item, start, now)
      if (planned.ok) slots.push({ start, end: planned.value.end })
    }
    return { gapStart: gap.start, gapEnd: gap.end, slots }
  })
}
