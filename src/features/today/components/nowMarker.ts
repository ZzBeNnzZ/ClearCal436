/**
 * Where the "Now" marker goes on the list timeline (half-open intervals, like everything else):
 *  - inside the earliest item that is in progress (start ≤ now < end); other in-progress items are counted;
 *  - otherwise inside the free-time row that contains now;
 *  - otherwise as its own row, sorted by time (before the first row, after the last, or between rows outside the
 *    scheduling hours).
 */
export type NowPlacement = { kind: 'item'; id: string; alsoInProgress: number } | { kind: 'gap'; start: string } | { kind: 'row' }

interface Timed {
  id: string
  start: string
  end: string
}

export function placeNow(now: number, items: readonly Timed[], gaps: readonly { start: string; end: string }[]): NowPlacement {
  const running = items
    .filter((i) => Date.parse(i.start) <= now && now < Date.parse(i.end))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.id.localeCompare(b.id))
  const first = running[0]
  if (first) return { kind: 'item', id: first.id, alsoInProgress: running.length - 1 }
  const gap = gaps.find((g) => Date.parse(g.start) <= now && now < Date.parse(g.end))
  return gap ? { kind: 'gap', start: gap.start } : { kind: 'row' }
}
