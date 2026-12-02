import { baseSnapshot, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import { pick, randInt } from '../../../test/prng'
import type { AppSnapshot, Id, Priority, TaskBlock } from '../../model/types'

/**
 * An independent reference model for the randomized feasibility tests. It works on a plain minute bitmap in UTC and
 * shares no code with the engine, so a bug in the engine's interval arithmetic cannot hide here.
 */
export const BASE_MS = Date.parse('2026-12-02T00:00:00Z')
export const iso = (minute: number): string => new Date(BASE_MS + minute * 60_000).toISOString()
const hhmm = (minuteOfDay: number): string => (minuteOfDay >= 1440 ? '24:00' : `${String(Math.floor(minuteOfDay / 60)).padStart(2, '0')}:${String(minuteOfDay % 60).padStart(2, '0')}`)

export type Range = [number, number]
export interface RTask {
  id: Id
  priority: Priority
  allowSplit: boolean
  minSession?: number
  maxSession?: number
  duration: number
  earliest?: number
  deadline: number
  windows?: Range[]
}
export interface RSpec {
  days: number
  windows: Range[]
  busy: Range[]
  tasks: RTask[]
}
export type Sessions = Map<Id, Range[]>

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const toWindows = (ranges: Range[]) => ranges.map(([a, b]) => ({ daysOfWeek: ALL_DAYS, startTime: hhmm(a), endTime: hhmm(b) }))

export function toSnapshot(spec: RSpec, blocks: { taskId: Id; range: Range }[] = []): AppSnapshot {
  const s = baseSnapshot('UTC')
  const withWindows: AppSnapshot = { ...s, preferences: { ...s.preferences, schedulingWindows: toWindows(spec.windows) } }
  const tasks = spec.tasks.map((t) =>
    makeTask(t.id, {
      priority: t.priority,
      allowSplit: t.allowSplit,
      durationMinutes: t.duration,
      deadline: iso(t.deadline),
      ...(t.earliest === undefined ? {} : { earliestStart: iso(t.earliest) }),
      ...(t.windows ? { preferredWindows: toWindows(t.windows) } : {}),
      ...(t.minSession === undefined ? {} : { minSessionMinutes: t.minSession }),
      ...(t.maxSession === undefined ? {} : { maxSessionMinutes: t.maxSession }),
    }),
  )
  const events = spec.busy.map(([a, b], i) =>
    makeEvent(`ev${String(i)}`, { start: iso(a), end: iso(b), span: { allDay: false, start: iso(a), end: iso(b), timeZone: 'UTC' } }),
  )
  const taskBlocks: TaskBlock[] = blocks.map((b, i) => makeBlock(`blk${String(i)}`, b.taskId, iso(b.range[0]), iso(b.range[1])))
  return withItems(withWindows, { tasks, events, blocks: taskBlocks })
}

const inRanges = (ranges: Range[], minuteOfDay: number) => ranges.some(([a, b]) => minuteOfDay >= a && minuteOfDay < b)

function busyMask(spec: RSpec): boolean[] {
  const mask = new Array<boolean>(spec.days * 1440).fill(false)
  for (const [a, b] of spec.busy) for (let m = Math.max(0, a); m < Math.min(mask.length, b); m++) mask[m] = true
  return mask
}

function allowedMask(spec: RSpec, task: RTask): boolean[] {
  const ranges = task.windows ?? spec.windows
  return Array.from({ length: spec.days * 1440 }, (_, m) => m >= (task.earliest ?? 0) && m < task.deadline && inRanges(ranges, m % 1440))
}

/** Minutes in which a task may run: inside its window and range, and not busy. */
export function usableMask(spec: RSpec, task: RTask): boolean[] {
  const busy = busyMask(spec)
  return allowedMask(spec, task).map((ok, m) => ok && !busy[m])
}

/** The hard rules, checked minute by minute and independently of the engine. */
export function isValidSchedule(spec: RSpec, sessions: Sessions): boolean {
  const busy = busyMask(spec)
  const used = new Array<boolean>(busy.length).fill(false)
  for (const task of spec.tasks) {
    const list = [...(sessions.get(task.id) ?? [])].sort((x, y) => x[0] - y[0])
    const allowed = allowedMask(spec, task)
    const min = task.minSession ?? 30
    let total = 0
    for (const [i, [a, b]] of list.entries()) {
      if (a % 15 !== 0 || b <= a) return false
      for (let m = a; m < b; m++) {
        if (m >= busy.length || busy[m] || used[m] || !allowed[m]) return false
        used[m] = true
      }
      total += b - a
      const next = list[i + 1]
      if (next && next[0] <= b) return false
      const length = b - a
      if (task.maxSession !== undefined && length > task.maxSession) return false
      const single = !task.allowSplit || task.duration < min
      if (!single && length < min) return false
    }
    if (total !== task.duration) return false
    if ((!task.allowSplit || task.duration < min) && list.length !== 1) return false
  }
  return true
}

/** Like `isValidSchedule` but a task may be scheduled partially (non-splittable tasks: none or all). */
export function isValidPartialSchedule(spec: RSpec, sessions: Sessions): boolean {
  const reduced: RSpec = {
    ...spec,
    tasks: spec.tasks.map((t) => {
      const placed = (sessions.get(t.id) ?? []).reduce((sum, [a, b]) => sum + (b - a), 0)
      return placed === 0 ? t : { ...t, duration: placed }
    }),
  }
  // A partially scheduled non-splittable task must still be all-or-nothing against its real duration.
  for (const t of spec.tasks) {
    const placed = (sessions.get(t.id) ?? []).reduce((sum, [a, b]) => sum + (b - a), 0)
    if (!t.allowSplit && placed !== 0 && placed !== t.duration) return false
    if (placed > t.duration) return false
  }
  const kept: Sessions = new Map([...sessions].filter(([, list]) => list.length > 0))
  const active: RSpec = { ...reduced, tasks: reduced.tasks.filter((t) => kept.has(t.id)) }
  return isValidSchedule(active, kept)
}

/** Exhaustive search over grid-aligned sessions. Only valid when every number in the spec is a multiple of 15. */
export function bruteForceFeasible(spec: RSpec): boolean {
  const slots = (spec.days * 1440) / 15
  const busy = busyMask(spec)
  const slotFree = Array.from({ length: slots }, (_, s) => !busy.slice(s * 15, s * 15 + 15).some(Boolean))
  const allowed = spec.tasks.map((t) => {
    const mask = allowedMask(spec, t)
    return Array.from({ length: slots }, (_, s) => mask[s * 15] === true)
  })
  const used = new Array<boolean>(slots).fill(false)

  const placeTask = (ti: number): boolean => {
    const task = spec.tasks[ti]
    if (!task) return true
    const need = task.duration / 15
    const minS = Math.ceil((task.minSession ?? 30) / 15)
    const maxS = task.maxSession === undefined ? Infinity : Math.floor(task.maxSession / 15)
    const single = !task.allowSplit || need < minS
    const room = allowed[ti]
    if (!room) return false

    const sessions = (remaining: number, from: number): boolean => {
      if (remaining === 0) return placeTask(ti + 1)
      const lengths = single ? [remaining] : Array.from({ length: Math.min(remaining, Number.isFinite(maxS) ? maxS : remaining) - minS + 1 }, (_, i) => minS + i)
      for (const length of lengths) {
        if (length > maxS || length > remaining) continue
        const left = remaining - length
        if (!single && left !== 0 && left < minS) continue
        for (let start = from; start + length <= slots; start++) {
          let ok = true
          for (let s = start; s < start + length; s++) if (!slotFree[s] || used[s] || !room[s]) { ok = false; break }
          if (!ok) continue
          for (let s = start; s < start + length; s++) used[s] = true
          const found = sessions(left, start + length + 1)
          for (let s = start; s < start + length; s++) used[s] = false
          if (found) return true
        }
      }
      return false
    }
    return sessions(need, 0)
  }
  return placeTask(0)
}

function randomRanges(rng: () => number, count: number, grid: number, maxLen: number, dayMinutes = 1440): Range[] {
  return Array.from({ length: count }, () => {
    const start = randInt(rng, 0, dayMinutes / grid - 2) * grid
    return [start, Math.min(dayMinutes, start + randInt(rng, 1, maxLen / grid) * grid)] as Range
  })
}

/** A random spec WITHOUT durations (constructive tests derive them from a placed schedule). */
export function randomSpec(rng: () => number, opts: { grid: number; days: number; maxTasks: number; busyGrid?: number }): RSpec {
  const { grid, days } = opts
  const busyGrid = opts.busyGrid ?? grid
  const spec: RSpec = { days, windows: randomRanges(rng, randInt(rng, 1, 2), grid, 480), busy: [], tasks: [] }
  const busyCount = randInt(rng, 0, 4)
  for (let i = 0; i < busyCount; i++) {
    const start = randInt(rng, 0, (days * 1440) / busyGrid - 2) * busyGrid
    spec.busy.push([start, start + randInt(rng, 1, 180 / busyGrid) * busyGrid])
  }
  const count = randInt(rng, 1, opts.maxTasks)
  for (let i = 0; i < count; i++) {
    const allowSplit = rng() < 0.55
    const min = rng() < 0.3 ? pick(rng, [15, 45, 60]) : undefined
    const max = rng() < 0.3 ? pick(rng, [45, 60, 90, 120]) : undefined
    const earliest = rng() < 0.3 ? randInt(rng, 0, (days * 1440) / grid / 2) * grid : undefined
    const deadline = randInt(rng, 2, (days * 1440) / grid) * grid
    spec.tasks.push({
      id: `t${String(i)}`,
      priority: pick(rng, ['high', 'medium', 'low', 'unlisted'] as const),
      allowSplit,
      duration: 0,
      deadline,
      ...(min === undefined ? {} : { minSession: min }),
      ...(max === undefined ? {} : { maxSession: max }),
      ...(earliest === undefined ? {} : { earliest }),
      ...(rng() < 0.3 ? { windows: randomRanges(rng, randInt(rng, 1, 2), grid, 360) } : {}),
    })
  }
  return spec
}

/**
 * Builds a VALID schedule by construction and sets each task's duration to what was placed, so a valid schedule
 * exists for the returned spec. Tasks that could not be placed are dropped. Odd minutes are added to a last session
 * sometimes, to exercise durations that are not multiples of 15.
 */
export function constructValidSchedule(rng: () => number, input: RSpec, opts: { allowOdd: boolean }): { spec: RSpec; sessions: Sessions } {
  const busy = busyMask(input)
  const used = new Array<boolean>(busy.length).fill(false)
  const sessions: Sessions = new Map()
  const tasks: RTask[] = []
  for (const task of input.tasks) {
    const allowed = allowedMask(input, task)
    const min = task.minSession ?? 30
    const wanted = task.allowSplit ? randInt(rng, 1, 3) : 1
    const placed: Range[] = []
    for (let i = 0; i < wanted; i++) {
      let length = Math.ceil(min / 15) * 15 + randInt(rng, 0, 4) * 15
      if (task.maxSession !== undefined) length = Math.min(length, Math.floor(task.maxSession / 15) * 15)
      if (length < min && task.allowSplit) break
      for (let attempt = 0; attempt < 40; attempt++) {
        const start = randInt(rng, 0, busy.length / 15 - 1) * 15
        const end = start + length
        if (end > busy.length) continue
        let ok = true
        for (let m = start - 1; m <= end; m++) {
          const inside = m >= start && m < end
          if (m < 0 || m >= busy.length) { if (inside) ok = false; continue }
          if (inside ? busy[m] || used[m] || !allowed[m] : used[m]) { ok = false; break }
        }
        if (!ok) continue
        for (let m = start; m < end; m++) used[m] = true
        placed.push([start, end])
        break
      }
    }
    if (placed.length === 0) continue
    placed.sort((a, b) => a[0] - b[0])
    const last = placed[placed.length - 1]
    if (opts.allowOdd && last && rng() < 0.3) {
      const extra = randInt(rng, 1, 14)
      let ok = last[1] + extra <= busy.length && (task.maxSession === undefined || last[1] - last[0] + extra <= task.maxSession)
      for (let m = last[1]; ok && m < last[1] + extra + 1; m++) if (m >= busy.length || busy[m] || used[m] || !allowed[m]) ok = false
      if (ok) {
        for (let m = last[1]; m < last[1] + extra; m++) used[m] = true
        last[1] += extra
      }
    }
    // Stretch some sessions to the end of their free run, so the schedule packs tightly and lengths are off-grid.
    if (opts.allowOdd) {
      for (const session of placed) {
        if (rng() >= 0.5) continue
        let end = session[1]
        const limit = task.maxSession === undefined ? Infinity : session[0] + task.maxSession
        const clash = (m: number) => placed.some((other) => other !== session && m >= other[0] - 1 && m <= other[1])
        while (end < busy.length && end < limit && !busy[end] && !used[end] && allowed[end] && !clash(end + 1)) {
          used[end] = true
          end += 1
        }
        session[1] = end
      }
    }
    const duration = placed.reduce((sum, [a, b]) => sum + (b - a), 0)
    sessions.set(task.id, placed)
    tasks.push({ ...task, duration })
  }
  return { spec: { ...input, tasks }, sessions }
}
