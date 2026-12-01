/** Half-open interval [start, end) in epoch milliseconds. Back-to-back intervals do not overlap. */
export interface Interval {
  start: number
  end: number
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && b.start < a.end
}

/** Sort and merge overlapping or touching intervals. */
export function mergeIntervals(list: readonly Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start)
  const merged: Interval[] = []
  for (const next of sorted) {
    const last = merged.at(-1)
    if (last && next.start <= last.end) {
      last.end = Math.max(last.end, next.end)
    } else {
      merged.push({ ...next })
    }
  }
  return merged
}

/** Remove every `remove` interval from every `from` interval. Result is sorted and merged. */
export function subtractIntervals(from: readonly Interval[], remove: readonly Interval[]): Interval[] {
  const busy = mergeIntervals(remove)
  const result: Interval[] = []
  for (const range of mergeIntervals(from)) {
    let cursor = range.start
    for (const b of busy) {
      if (b.end <= cursor || b.start >= range.end) continue
      if (b.start > cursor) result.push({ start: cursor, end: b.start })
      cursor = Math.max(cursor, b.end)
    }
    if (cursor < range.end) result.push({ start: cursor, end: range.end })
  }
  return result
}

export function durationMinutes(i: Interval): number {
  return Math.round((i.end - i.start) / 60_000)
}
