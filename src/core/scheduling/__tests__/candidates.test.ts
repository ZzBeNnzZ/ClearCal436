import { instantFromLocal, localTimeOf } from '../../time/dates'
import { freeIntervals, slotStarts } from '../candidates'

const ZONE = 'America/Chicago'
const at = (time: string, date = '2026-11-30') => Date.parse(instantFromLocal(date, time, ZONE))
const local = (ms: number) => localTimeOf(new Date(ms).toISOString(), ZONE)
const HOUR = 3_600_000

describe('SPEC §4.2 free intervals and the slot grid', () => {
  it('subtracts busy time from the windows, keeping back-to-back edges free', () => {
    expect(freeIntervals([{ start: at('07:00'), end: at('18:00') }], [{ start: at('08:00'), end: at('11:00') }])).toEqual([
      { start: at('07:00'), end: at('08:00') },
      { start: at('11:00'), end: at('18:00') },
    ])
  })

  it('snaps starts up to local quarter hours and keeps the exact duration', () => {
    const starts = [...slotStarts({ start: at('11:07'), end: at('14:00') }, 2 * HOUR)].map(local)
    expect(starts).toEqual(['11:15', '11:30', '11:45', '12:00'])
  })

  it('yields only the exact fit when the interval equals the duration', () => {
    expect([...slotStarts({ start: at('11:00'), end: at('12:00') }, HOUR)].map(local)).toEqual(['11:00'])
  })

  it('yields nothing when the interval is a minute too short', () => {
    expect([...slotStarts({ start: at('11:00'), end: at('11:59') }, HOUR)]).toEqual([])
  })

  it('keeps local quarter hours through both 1 AM hours on the fall-back day', () => {
    const starts = [...slotStarts({ start: at('00:50', '2026-11-01'), end: at('03:00', '2026-11-01') }, HOUR)]
    // 00:50 → 01:00 CDT; then 01:00 CST repeats; 2:00 CST is the last start.
    expect(starts.map(local)).toEqual(['01:00', '01:15', '01:30', '01:45', '01:00', '01:15', '01:30', '01:45', '02:00'])
    expect(starts.every((s) => s % (15 * 60_000) === 0)).toBe(true)
  })
})
