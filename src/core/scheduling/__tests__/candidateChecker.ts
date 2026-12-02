import type { AppSnapshot, FlexibleTask, Id, TaskBlock, TimeWindow } from '../../model/types'
import { busyIntervals } from '../../schedule/busy'
import type { GeneratedCandidate } from '../types'

/**
 * Independent checker for generated candidates in scenario tests. It re-derives every hard rule from the snapshot and
 * the clock, minute by minute where windows are involved, and shares no scheduling-engine code (it only uses the
 * existing calendar facts: busy intervals from `core/schedule/busy`).
 */
const GRID = 15 * 60_000
const MIN = 60_000

const localParts = new Map<string, { weekday: number; minuteOfDay: number; date: string }>()
function local(ms: number, zone: string) {
  const key = `${zone}|${String(Math.floor(ms / MIN))}`
  const cached = localParts.get(key)
  if (cached) return cached
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday ?? '')
  const value = { weekday, minuteOfDay: Number(parts.hour) * 60 + Number(parts.minute), date: `${parts.year}-${parts.month}-${parts.day}` }
  localParts.set(key, value)
  return value
}
const toMinutes = (time: string) => (time === '24:00' ? 1440 : Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)))
const inWindow = (w: TimeWindow, p: { weekday: number; minuteOfDay: number; date: string }) =>
  w.daysOfWeek.includes(p.weekday) && p.minuteOfDay >= toMinutes(w.startTime) && p.minuteOfDay < toMinutes(w.endTime) && (!w.startDate || p.date >= w.startDate) && (!w.endDate || p.date <= w.endDate)

export interface CheckOptions {
  mode: 'keep' | 'reorganize'
}

export function checkCandidate(s: AppSnapshot, now: Date, candidate: GeneratedCandidate, opts: CheckOptions): string[] {
  const problems: string[] = []
  const zone = s.preferences.timeZone
  const nowR = Math.ceil(now.getTime() / GRID) * GRID
  const tasks = new Map<Id, FlexibleTask>(s.flexibleTasks.map((t) => [t.id, t]))
  const blocksOf = (id: Id): TaskBlock[] => s.taskBlocks.filter((b) => b.taskId === id)
  const ms = (iso: string) => Date.parse(iso)

  const retained = new Set(candidate.allocations.flatMap((a) => a.retainedBlockIds))
  const pinned = new Set(candidate.allocations.flatMap((a) => a.pinnedBlockIds))
  const replaced = new Set<Id>()
  if (opts.mode === 'reorganize') {
    for (const a of candidate.allocations) for (const b of blocksOf(a.taskId)) if (ms(b.start) >= nowR && !retained.has(b.id) && !pinned.has(b.id)) replaced.add(b.id)
  }
  const horizon = Math.max(...candidate.allocations.map((a) => ms((tasks.get(a.taskId) as FlexibleTask).deadline)), nowR + MIN)
  const busy = busyIntervals(s, { start: new Date(nowR).toISOString(), end: new Date(horizon).toISOString() }, { excludeBlockIds: replaced })

  const all: { id: Id; start: number; end: number }[] = []
  for (const a of candidate.allocations) {
    const task = tasks.get(a.taskId)
    if (!task) {
      problems.push(`unknown task ${a.taskId}`)
      continue
    }
    const windows = task.preferredWindows ?? s.preferences.schedulingWindows
    const min = task.minSessionMinutes ?? 30
    const max = task.maxSessionMinutes
    const before = blocksOf(a.taskId)
    const preservedMinutes = before.filter((b) => (opts.mode === 'keep' ? true : ms(b.start) < nowR)).reduce((t, b) => t + (ms(b.end) - ms(b.start)) / MIN, 0)
    const pinnedMinutes = before.filter((b) => pinned.has(b.id)).reduce((t, b) => t + (ms(b.end) - ms(b.start)) / MIN, 0)
    const retainedMinutes = before.filter((b) => retained.has(b.id)).reduce((t, b) => t + (ms(b.end) - ms(b.start)) / MIN, 0)
    const fresh = [...a.newBlocks].sort((x, y) => ms(x.start) - ms(y.start))
    let newMinutes = 0
    fresh.forEach((b, i) => {
      const start = ms(b.start)
      const end = ms(b.end)
      newMinutes += (end - start) / MIN
      if (start % GRID !== 0) problems.push(`${a.taskId}: start ${b.start} is off the grid`)
      if (end <= start) problems.push(`${a.taskId}: empty block`)
      if (start < nowR) problems.push(`${a.taskId}: starts before now`)
      if (task.earliestStart && start < ms(task.earliestStart)) problems.push(`${a.taskId}: before earliest start`)
      if (end > ms(task.deadline)) problems.push(`${a.taskId}: after deadline`)
      for (let m = start; m < end; m += MIN) {
        if (!windows.some((w) => inWindow(w, local(m, zone)))) {
          problems.push(`${a.taskId}: outside windows at ${new Date(m).toISOString()}`)
          break
        }
      }
      if (busy.some((i2) => start < i2.end && i2.start < end)) problems.push(`${a.taskId}: overlaps busy time`)
      const next = fresh[i + 1]
      if (next && ms(next.start) <= end) problems.push(`${a.taskId}: touching or overlapping sessions`)
      all.push({ id: a.taskId, start, end })
    })
    const need = Math.max(0, task.durationMinutes - preservedMinutes - pinnedMinutes)
    const target = opts.mode === 'reorganize' ? Math.max(need, before.filter((b) => ms(b.start) >= nowR && !pinned.has(b.id)).reduce((t, b) => t + (ms(b.end) - ms(b.start)) / MIN, 0)) : need
    if (newMinutes + retainedMinutes > target + 1e-9) problems.push(`${a.taskId}: places ${String(newMinutes + retainedMinutes)} of ${String(target)}`)
    if (a.status === 'complete' && Math.abs(newMinutes + retainedMinutes - target) > 1e-9) problems.push(`${a.taskId}: claimed complete with ${String(newMinutes + retainedMinutes)} of ${String(target)}`)
    if (Math.abs(a.unscheduledMinutes - Math.max(0, target - newMinutes - retainedMinutes)) > 1e-9) problems.push(`${a.taskId}: unscheduled minutes wrong`)
    // Session rules apply to freshly proposed sessions: one session if it cannot split, at least the minimum
    // (unless the whole need is below it and there is a single session), at most the maximum.
    if (!task.allowSplit && fresh.length > 1) problems.push(`${a.taskId}: several sessions for a non-splittable task`)
    for (const b of fresh) {
      const length = (ms(b.end) - ms(b.start)) / MIN
      if (max !== undefined && length > max) problems.push(`${a.taskId}: session ${String(length)} longer than max ${String(max)}`)
      if (task.allowSplit && length < min && !(need < min && fresh.length === 1)) problems.push(`${a.taskId}: tiny fragment ${String(length)} (min ${String(min)})`)
    }
    if (opts.mode === 'reorganize') {
      const after = preservedMinutes + pinnedMinutes + retainedMinutes + newMinutes
      const previous = before.reduce((t, b) => t + (ms(b.end) - ms(b.start)) / MIN, 0)
      if (after + 1e-9 < previous) problems.push(`${a.taskId}: allocation shrank from ${String(previous)} to ${String(after)}`)
    }
  }
  // New blocks never overlap each other (any tasks) or retained/pinned/preserved blocks (already in `busy`).
  all.sort((x, y) => x.start - y.start)
  for (let i = 1; i < all.length; i++) if ((all[i] as { start: number }).start < (all[i - 1] as { end: number }).end) problems.push('new blocks overlap each other')
  return problems
}
