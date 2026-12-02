import { instantFromLocal, localTimeOf } from '../../time/dates'
import { GRID_MS } from '../constants'
import { alignDown, alignedRuns, alignUp, canHost, isOnGrid, latestStartIn } from '../grid'

const t = (date: string, time: string, zone = 'America/Chicago') => Date.parse(instantFromLocal(date, time, zone))
const minutes = (n: number) => n * 60_000

describe('AT-39 the 15-minute epoch grid', () => {
  it('aligns up and down, leaving grid points unchanged', () => {
    expect(alignUp(0)).toBe(0)
    expect(alignUp(1)).toBe(GRID_MS)
    expect(alignUp(GRID_MS)).toBe(GRID_MS)
    expect(alignUp(GRID_MS + 1)).toBe(2 * GRID_MS)
    expect(alignDown(GRID_MS - 1)).toBe(0)
    expect(alignDown(GRID_MS)).toBe(GRID_MS)
    expect(alignUp(-1)).toBe(0)
    expect(isOnGrid(2 * GRID_MS)).toBe(true)
    expect(isOnGrid(2 * GRID_MS + 1)).toBe(false)
  })

  it.each(['America/Chicago', 'Asia/Kolkata', 'Asia/Kathmandu', 'Australia/Lord_Howe', 'Pacific/Chatham', 'Europe/London'])(
    'grid points are local quarter hours in %s, including across DST changes',
    (zone) => {
      for (const start of ['2026-03-01', '2026-11-01', '2027-03-14', '2027-04-04']) {
        const base = Date.parse(`${start}T00:00:00Z`)
        for (let i = 0; i < 400; i++) {
          const g = alignUp(base + i * 7 * 60_000 + 13_000)
          const mm = Number(localTimeOf(new Date(g).toISOString(), zone).slice(3, 5))
          expect(mm % 15).toBe(0)
        }
      }
    },
  )

  it('starts at the first grid point at or after the free interval start', () => {
    const a = t('2026-12-02', '10:05')
    expect(new Date(alignUp(a)).toISOString()).toBe(new Date(t('2026-12-02', '10:15')).toISOString())
  })

  it('does not fit a 50-minute need in [10:05, 11:00) but fits in [10:05, 11:10) (exact duration, never rounded)', () => {
    const tight = { start: t('2026-12-02', '10:05'), end: t('2026-12-02', '11:00') }
    const roomy = { start: t('2026-12-02', '10:05'), end: t('2026-12-02', '11:10') }
    expect(canHost(tight, 50)).toBe(false)
    expect(canHost(roomy, 50)).toBe(true)
    expect(latestStartIn(roomy, 50)).toBe(t('2026-12-02', '10:15'))
  })

  it('handles needs that are not multiples of 15 and exact fits', () => {
    const exact = { start: t('2026-12-02', '10:00'), end: t('2026-12-02', '10:35') }
    expect(canHost(exact, 35)).toBe(true)
    expect(canHost(exact, 36)).toBe(false)
    expect(canHost({ start: exact.start, end: exact.start + minutes(7) }, 7)).toBe(true)
    expect(latestStartIn(exact, 35)).toBe(exact.start)
    expect(latestStartIn(exact, 36)).toBeNull()
  })

  it('the latest start is the last grid point that still fits', () => {
    const i = { start: t('2026-12-02', '10:00'), end: t('2026-12-02', '11:20') }
    // 30 minutes: latest start with end <= 11:20 is 10:45 (ends 11:15); 11:00 would end 11:30.
    expect(latestStartIn(i, 30)).toBe(t('2026-12-02', '10:45'))
  })

  it('turns free intervals into startable runs, dropping those too short to hold any grid start', () => {
    const runs = alignedRuns([
      { start: t('2026-12-02', '10:05'), end: t('2026-12-02', '10:50') },
      { start: t('2026-12-02', '11:01'), end: t('2026-12-02', '11:14') },
      { start: t('2026-12-02', '12:00'), end: t('2026-12-02', '12:30') },
    ])
    expect(runs).toEqual([
      { start: t('2026-12-02', '10:15'), end: t('2026-12-02', '10:50') },
      { start: t('2026-12-02', '12:00'), end: t('2026-12-02', '12:30') },
    ])
  })

  it('keeps wall-clock quarter hours on the DST fall-back day (25 hours)', () => {
    const start = t('2026-11-01', '00:00')
    const end = t('2026-11-02', '00:00')
    expect((end - start) / 3_600_000).toBe(25)
    expect(isOnGrid(start)).toBe(true)
    expect(isOnGrid(end)).toBe(true)
  })
})
