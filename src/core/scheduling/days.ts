import { addDaysToLocalDate, instantFromLocal, localDateOf } from '../time/dates'
import { SCHEDULING } from './constants'
import { makeDayIndex, type DayIndex } from './strategies'
import type { SchedulingContext } from './types'

export interface Days {
  index: DayIndex
  /** Local calendar date of each day in the index. */
  dates: string[]
}

/** Local midnights from today's through the horizon, so every instant belongs to a day. Shared by generation and scoring. */
export function buildDays(ctx: Pick<SchedulingContext, 'horizon' | 'timeZone'>): Days {
  const startDate = localDateOf(new Date(ctx.horizon.start).toISOString(), ctx.timeZone)
  const starts: number[] = []
  const dates: string[] = []
  for (let k = 0; k < SCHEDULING.horizonDays + 2; k++) {
    const date = addDaysToLocalDate(startDate, k)
    const at = Date.parse(instantFromLocal(date, '00:00', ctx.timeZone))
    if (k > 0 && at >= ctx.horizon.end) break
    starts.push(at)
    dates.push(date)
  }
  return { index: makeDayIndex(starts), dates }
}
