import type { FlexibleTask, Preferences, TimeWindow } from '../model/types'
import type { Range } from '../recurrence/expand'
import { windowsOn } from '../schedule/windows'
import { addDaysToLocalDate, localDateOf } from '../time/dates'
import { mergeIntervals, type Interval } from '../time/intervals'

export const SLOT_MS = 15 * 60_000

/**
 * Every current IANA offset (and DST shift) is a multiple of 15 minutes, so epoch quarter hours are
 * also local :00/:15/:30/:45 in any zone. That keeps the slot grid correct across DST without zone math.
 */
export function roundUpToSlot(time: Date | number): number {
  const ms = typeof time === 'number' ? time : time.getTime()
  return Math.ceil(ms / SLOT_MS) * SLOT_MS
}

export interface WindowOptions {
  /** Explicitly chosen by the user: search the whole day instead of their usual hours. */
  relax?: 'whole-day'
}

const WHOLE_DAY: TimeWindow[] = [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00' }]

export function taskWindows(task: FlexibleTask, prefs: Preferences): TimeWindow[] {
  return task.preferredWindows ?? prefs.schedulingWindows
}

/** The task's hours, clipped to [max(now rounded, earliest start, range start), min(deadline, range end)). */
export function effectiveWindowIntervals(task: FlexibleTask, prefs: Preferences, now: Date, range: Range, opts: WindowOptions = {}): Interval[] {
  const lower = Math.max(roundUpToSlot(now), task.earliestStart ? Date.parse(task.earliestStart) : -Infinity, Date.parse(range.start))
  const upper = Math.min(Date.parse(task.deadline), Date.parse(range.end))
  if (!(upper > lower)) return []
  const windows = opts.relax === 'whole-day' ? WHOLE_DAY : taskWindows(task, prefs)
  const zone = prefs.timeZone
  const last = localDateOf(new Date(upper).toISOString(), zone)
  const intervals: Interval[] = []
  // Start a day early so a window that crosses midnight into the first day is not missed.
  for (let day = addDaysToLocalDate(localDateOf(new Date(lower).toISOString(), zone), -1); day <= last; day = addDaysToLocalDate(day, 1)) {
    for (const w of windowsOn(windows, day, zone)) {
      const start = Math.max(w.start, lower)
      const end = Math.min(w.end, upper)
      if (end > start) intervals.push({ start, end })
    }
  }
  return mergeIntervals(intervals)
}
