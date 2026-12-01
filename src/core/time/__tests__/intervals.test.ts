import { durationMinutes, mergeIntervals, overlaps, subtractIntervals, type Interval } from '../intervals'

const iv = (start: number, end: number): Interval => ({ start, end })

describe('half-open interval math', () => {
  it('treats back-to-back intervals as not overlapping', () => {
    expect(overlaps(iv(0, 10), iv(10, 20))).toBe(false)
    expect(overlaps(iv(0, 11), iv(10, 20))).toBe(true)
  })

  it('merges overlapping and touching intervals in sorted order', () => {
    expect(mergeIntervals([iv(5, 10), iv(0, 6), iv(20, 30)])).toEqual([iv(0, 10), iv(20, 30)])
    expect(mergeIntervals([iv(0, 10), iv(10, 20)])).toEqual([iv(0, 20)])
    expect(mergeIntervals([])).toEqual([])
  })

  it('subtracts busy intervals from free ranges', () => {
    expect(subtractIntervals([iv(0, 100)], [iv(10, 20), iv(50, 60)])).toEqual([iv(0, 10), iv(20, 50), iv(60, 100)])
    expect(subtractIntervals([iv(0, 100)], [iv(0, 100)])).toEqual([])
    expect(subtractIntervals([iv(0, 100)], [iv(-10, 5), iv(95, 200)])).toEqual([iv(5, 95)])
  })

  it('computes whole-minute durations', () => {
    expect(durationMinutes(iv(0, 50 * 60_000))).toBe(50)
  })
})
