import type { Id } from '../model/types'
import { mergeIntervals, type Interval } from '../time/intervals'
import { SCHEDULING } from './constants'
import { overlapMs } from './occupancy'
import type { GeneratedCandidate, SchedulingContext } from './types'

const MS = 60_000

/**
 * A candidate reduced to what the user would see: the final sessions of every task (proposed plus retained existing
 * blocks), sorted and merged. Block order, block ids, strategy, ordering and search path play no part, so identical
 * schedules compare equal however they were found.
 */
export interface CanonicalForm {
  signature: string
  spans: Map<Id, Interval[]>
  sessions: Map<Id, number>
  placedMinutes: number
}

const sumMs = (list: readonly Interval[]) => list.reduce((t, i) => t + (i.end - i.start), 0)

export function canonicalForm(ctx: SchedulingContext, candidate: GeneratedCandidate): CanonicalForm {
  const originals = new Map(ctx.movableBlocks.map((b) => [b.id, { start: Date.parse(b.start), end: Date.parse(b.end) }]))
  const spans = new Map<Id, Interval[]>()
  const sessions = new Map<Id, number>()
  let placed = 0
  const parts: string[] = []
  for (const a of [...candidate.allocations].sort((x, y) => (x.taskId < y.taskId ? -1 : x.taskId > y.taskId ? 1 : 0))) {
    const raw: Interval[] = a.newBlocks.map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }))
    for (const id of a.retainedBlockIds) {
      const o = originals.get(id)
      if (o) raw.push(o)
    }
    const merged = mergeIntervals(raw)
    spans.set(a.taskId, merged)
    sessions.set(a.taskId, merged.length)
    placed += sumMs(merged) / MS
    parts.push(`${a.taskId}:${merged.map((i) => `${String(i.start)}-${String(i.end)}`).join(',')}`)
  }
  return { signature: parts.join(';'), spans, sessions, placedMinutes: placed }
}

/** One representative per canonical schedule: the smallest candidate id, so the result never depends on input order. */
export function dedupeCanonical(ctx: SchedulingContext, candidates: readonly GeneratedCandidate[]): { unique: GeneratedCandidate[]; removed: number } {
  const best = new Map<string, GeneratedCandidate>()
  for (const c of candidates) {
    const key = canonicalForm(ctx, c).signature
    const current = best.get(key)
    if (!current || c.id < current.id) best.set(key, c)
  }
  const unique = [...best.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return { unique, removed: candidates.length - unique.length }
}

/**
 * Distance between two schedules in minutes: per task, the scheduled time that only one of them has, plus
 * `sessionCountMinutes` for every session more or fewer. It covers moved or resized sessions, swapped tasks, and tasks
 * scheduled in one but not the other, and keeps one long session distinct from the same work split in two.
 */
export function diversityDistance(a: CanonicalForm, b: CanonicalForm): number {
  let total = 0
  for (const id of new Set([...a.spans.keys(), ...b.spans.keys()])) {
    const x = a.spans.get(id) ?? []
    const y = b.spans.get(id) ?? []
    let shared = 0
    for (const i of x) shared += overlapMs(y, i)
    total += (sumMs(x) + sumMs(y) - 2 * shared) / MS
    total += SCHEDULING.diversity.sessionCountMinutes * Math.abs((a.sessions.get(id) ?? 0) - (b.sessions.get(id) ?? 0))
  }
  return total
}

/** Two candidates are different alternatives when their distance reaches this many minutes. */
export function diversityThreshold(a: CanonicalForm, b: CanonicalForm): number {
  return Math.max(SCHEDULING.diversity.minMinutes, SCHEDULING.diversity.fraction * Math.max(a.placedMinutes, b.placedMinutes))
}

export const areDiverse = (a: CanonicalForm, b: CanonicalForm): boolean => diversityDistance(a, b) >= diversityThreshold(a, b)
