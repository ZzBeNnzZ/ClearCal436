import type { TimeWindow } from '../../model/types'
import { makeTask, ZONE, at } from '../../../test/builders'
import { instantFromLocal } from '../../time/dates'
import { DEFAULT_PREFERENCES } from '../../model/defaults'
import { effectiveWindows, horizonCapMs, taskUsableIntervals, taskUsableRange, windowIntervalsInRange } from '../availability'

const ms = (date: string, time: string, zone = ZONE) => Date.parse(instantFromLocal(date, time, zone))
const prefs = DEFAULT_PREFERENCES(ZONE)
const total = (list: { start: number; end: number }[]) => list.reduce((sum, i) => sum + (i.end - i.start) / 60_000, 0)

describe('FR-010 / AT-11 availability windows', () => {
  it("uses the task's own windows instead of the defaults when it has them", () => {
    const own: TimeWindow[] = [{ daysOfWeek: [1], startTime: '13:00', endTime: '15:00' }]
    expect(effectiveWindows(makeTask('t', { preferredWindows: own }), prefs)).toBe(own)
    expect(effectiveWindows(makeTask('t'), prefs)).toBe(prefs.schedulingWindows)
  })

  it('expands the default 7 AM to midnight window per day, with 24:00 as the next midnight', () => {
    const range = { start: ms('2026-12-02', '00:00'), end: ms('2026-12-04', '00:00') }
    const got = windowIntervalsInRange(prefs.schedulingWindows, range, ZONE)
    expect(got).toEqual([
      { start: ms('2026-12-02', '07:00'), end: ms('2026-12-03', '00:00') },
      { start: ms('2026-12-03', '07:00'), end: ms('2026-12-04', '00:00') },
    ])
  })

  it('clips to the range and merges overlapping or touching windows, in order', () => {
    const windows: TimeWindow[] = [
      { daysOfWeek: [3], startTime: '13:00', endTime: '17:00' },
      { daysOfWeek: [3], startTime: '09:00', endTime: '12:00' },
      { daysOfWeek: [3], startTime: '12:00', endTime: '13:00' },
      { daysOfWeek: [3], startTime: '16:00', endTime: '18:00' },
    ]
    const range = { start: ms('2026-12-02', '10:00'), end: ms('2026-12-02', '17:30') }
    expect(windowIntervalsInRange(windows, range, ZONE)).toEqual([{ start: ms('2026-12-02', '10:00'), end: ms('2026-12-02', '17:30') }])
  })

  it('supports several windows per day and weekday-specific windows', () => {
    const windows: TimeWindow[] = [
      { daysOfWeek: [1, 3], startTime: '08:00', endTime: '10:00' },
      { daysOfWeek: [1, 3], startTime: '14:00', endTime: '16:00' },
      { daysOfWeek: [6], startTime: '10:00', endTime: '12:00' },
    ]
    const range = { start: ms('2026-11-30', '00:00'), end: ms('2026-12-06', '00:00') }
    const got = windowIntervalsInRange(windows, range, ZONE)
    expect(got.map((i) => [new Date(i.start).toISOString(), new Date(i.end).toISOString()])).toEqual([
      [at('2026-11-30', '08:00'), at('2026-11-30', '10:00')],
      [at('2026-11-30', '14:00'), at('2026-11-30', '16:00')],
      [at('2026-12-02', '08:00'), at('2026-12-02', '10:00')],
      [at('2026-12-02', '14:00'), at('2026-12-02', '16:00')],
      [at('2026-12-05', '10:00'), at('2026-12-05', '12:00')],
    ])
  })

  it('honors optional start and end dates of a window (inclusive)', () => {
    const windows: TimeWindow[] = [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '09:00', endTime: '10:00', startDate: '2026-12-02', endDate: '2026-12-03' }]
    const range = { start: ms('2026-12-01', '00:00'), end: ms('2026-12-05', '00:00') }
    expect(windowIntervalsInRange(windows, range, ZONE).map((i) => i.start)).toEqual([ms('2026-12-02', '09:00'), ms('2026-12-03', '09:00')])
  })

  it('measures 25 hours on the fall-back day and 23 on the spring-forward day for an all-day window', () => {
    const all: TimeWindow[] = [{ daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00' }]
    expect(total(windowIntervalsInRange(all, { start: ms('2026-11-01', '00:00'), end: ms('2026-11-02', '00:00') }, ZONE))).toBe(25 * 60)
    expect(total(windowIntervalsInRange(all, { start: ms('2027-03-14', '00:00'), end: ms('2027-03-15', '00:00') }, ZONE))).toBe(23 * 60)
  })

  it('keeps a 7 AM to midnight window at 17 hours on both DST days', () => {
    for (const day of ['2026-11-01', '2027-03-14']) {
      const next = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
      expect(total(windowIntervalsInRange(prefs.schedulingWindows, { start: ms(day, '00:00'), end: ms(next, '00:00') }, ZONE))).toBe(17 * 60)
    }
  })

  it('works in zones with 30- and 45-minute offsets', () => {
    for (const zone of ['Asia/Kolkata', 'Asia/Kathmandu', 'Australia/Lord_Howe']) {
      const range = { start: ms('2026-12-02', '00:00', zone), end: ms('2026-12-03', '00:00', zone) }
      expect(total(windowIntervalsInRange(prefs.schedulingWindows, range, zone))).toBe(17 * 60)
    }
  })
})

describe('FR-010 / FR-011 usable time of a task', () => {
  const nowR = ms('2026-12-01', '06:00')
  const horizonEnd = ms('2027-06-01', '00:00')

  it('is [max(now, earliest start), min(deadline, horizon))', () => {
    const task = makeTask('t', { earliestStart: at('2026-12-02', '00:00'), deadline: at('2026-12-04', '10:00') })
    expect(taskUsableRange(task, nowR, horizonEnd)).toEqual({ start: ms('2026-12-02', '00:00'), end: ms('2026-12-04', '10:00') })
    expect(taskUsableRange(makeTask('u', { deadline: at('2026-12-04', '10:00') }), nowR, horizonEnd)).toEqual({ start: nowR, end: ms('2026-12-04', '10:00') })
    expect(taskUsableRange(makeTask('v', { deadline: at('2028-01-01', '10:00') }), nowR, horizonEnd)).toEqual({ start: nowR, end: horizonEnd })
  })

  it('is null when nothing remains between start and end', () => {
    expect(taskUsableRange(makeTask('t', { deadline: at('2026-12-01', '06:00') }), nowR, horizonEnd)).toBeNull()
    expect(taskUsableRange(makeTask('t', { earliestStart: at('2026-12-05', '00:00'), deadline: at('2026-12-04', '10:00') }), nowR, horizonEnd)).toBeNull()
  })

  it('subtracts busy time from the windows inside the usable range', () => {
    const task = makeTask('t', { deadline: at('2026-12-02', '12:00') })
    const busy = [{ start: ms('2026-12-02', '09:00'), end: ms('2026-12-02', '10:00') }]
    const got = taskUsableIntervals(task, prefs, { start: nowR, end: horizonEnd }, busy)
    expect(got).toEqual([
      { start: ms('2026-12-01', '07:00'), end: ms('2026-12-02', '00:00') },
      { start: ms('2026-12-02', '07:00'), end: ms('2026-12-02', '09:00') },
      { start: ms('2026-12-02', '10:00'), end: ms('2026-12-02', '12:00') },
    ])
  })

  it('returns nothing for a task whose windows never meet its range', () => {
    const task = makeTask('t', { deadline: at('2026-12-02', '12:00'), preferredWindows: [{ daysOfWeek: [6], startTime: '09:00', endTime: '10:00' }] })
    expect(taskUsableIntervals(task, prefs, { start: nowR, end: horizonEnd }, [])).toEqual([])
  })
})

describe('AT-38 scheduling horizon', () => {
  it('ends at local midnight 182 days after today, using calendar days so DST cannot shift it', () => {
    // 2026-11-01 + 182 days = 2027-05-02 (a DST change lies inside the span).
    expect(horizonCapMs(ms('2026-11-01', '09:00'), ZONE)).toBe(ms('2027-05-02', '00:00'))
    expect(horizonCapMs(ms('2026-12-01', '23:59'), ZONE)).toBe(ms('2027-06-01', '00:00'))
  })

  it("follows the workspace zone's calendar date, not the host's", () => {
    // 2026-12-02 03:00 UTC is still Dec 1 in Chicago and already Dec 2 in Tokyo.
    const now = Date.parse('2026-12-02T03:00:00Z')
    expect(horizonCapMs(now, 'America/Chicago')).toBe(ms('2027-06-01', '00:00', 'America/Chicago'))
    expect(horizonCapMs(now, 'Asia/Tokyo')).toBe(ms('2027-06-02', '00:00', 'Asia/Tokyo'))
  })
})
