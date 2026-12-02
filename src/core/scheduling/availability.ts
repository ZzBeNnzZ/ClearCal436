import type { FlexibleTask, Preferences, TimeWindow } from '../model/types'
import { addDaysToLocalDate, instantFromLocal, localDateOf } from '../time/dates'
import { mergeIntervals, subtractIntervals, type Interval } from '../time/intervals'
import { windowsOn } from '../schedule/windows'
import { SCHEDULING } from './constants'

/** A task's own windows replace the default scheduling windows (FR-010). */
export function effectiveWindows(task: FlexibleTask, prefs: Preferences): readonly TimeWindow[] {
  return task.preferredWindows ?? prefs.schedulingWindows
}

/** The windows expanded per local date, clipped to `range`, sorted and merged. `24:00` means the next local midnight. */
export function windowIntervalsInRange(windows: readonly TimeWindow[], range: Interval, zone: string): Interval[] {
  if (range.end <= range.start) return []
  const first = localDateOf(new Date(range.start).toISOString(), zone)
  const last = localDateOf(new Date(range.end - 1).toISOString(), zone)
  const clipped: Interval[] = []
  for (let date = first; date <= last; date = addDaysToLocalDate(date, 1)) {
    for (const window of windowsOn(windows, date, zone)) {
      const start = Math.max(window.start, range.start)
      const end = Math.min(window.end, range.end)
      if (end > start) clipped.push({ start, end })
    }
  }
  return mergeIntervals(clipped)
}

/** `[max(now, earliest start), min(deadline, horizon end))`, or null when nothing lies between them. */
export function taskUsableRange(task: FlexibleTask, nowRounded: number, horizonEnd: number): Interval | null {
  const start = Math.max(nowRounded, task.earliestStart === undefined ? nowRounded : Date.parse(task.earliestStart))
  const end = Math.min(Date.parse(task.deadline), horizonEnd)
  return end > start ? { start, end } : null
}

/** Exact free time of one task inside `range`: its windows within its usable range, minus every busy interval. */
export function taskUsableIntervals(task: FlexibleTask, prefs: Preferences, range: Interval, busy: readonly Interval[]): Interval[] {
  const usable = taskUsableRange(task, range.start, range.end)
  if (!usable) return []
  const windows = windowIntervalsInRange(effectiveWindows(task, prefs), usable, prefs.timeZone)
  return subtractIntervals(windows, busy)
}

/** Local midnight `horizonDays` calendar days after today in the workspace zone (DST cannot shift it). */
export function horizonCapMs(nowMs: number, zone: string): number {
  const today = localDateOf(new Date(nowMs).toISOString(), zone)
  return Date.parse(instantFromLocal(addDaysToLocalDate(today, SCHEDULING.horizonDays), '00:00', zone))
}
