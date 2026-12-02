import { addBlocks, containsInterval, expandIntervals, overlapMs } from '../occupancy'

const iv = (start: number, end: number) => ({ start, end })

describe('FR-011 occupancy helpers keep availability immutable', () => {
  it('adds blocks as a new merged list and leaves the original untouched (so backtracking restores it)', () => {
    const before = [iv(0, 10), iv(20, 30)]
    const snapshot = JSON.stringify(before)
    const after = addBlocks(before, [iv(10, 15), iv(40, 50)])
    expect(after).toEqual([iv(0, 15), iv(20, 30), iv(40, 50)])
    expect(JSON.stringify(before)).toBe(snapshot)
  })

  it('measures overlap exactly', () => {
    const list = [iv(0, 10), iv(20, 30), iv(40, 50)]
    expect(overlapMs(list, iv(5, 25))).toBe(5 + 5)
    expect(overlapMs(list, iv(10, 20))).toBe(0)
    expect(overlapMs(list, iv(-5, 100))).toBe(30)
    expect(overlapMs([], iv(0, 1))).toBe(0)
  })

  it('expands intervals by a margin and merges them', () => {
    expect(expandIntervals([iv(10, 20), iv(25, 30)], 5)).toEqual([iv(5, 35)])
    expect(expandIntervals([iv(10, 20)], 0)).toEqual([iv(10, 20)])
  })

  it('tests containment in a single interval', () => {
    const list = [iv(0, 10), iv(20, 30)]
    expect(containsInterval(list, iv(2, 8))).toBe(true)
    expect(containsInterval(list, iv(0, 10))).toBe(true)
    expect(containsInterval(list, iv(8, 22))).toBe(false)
    expect(containsInterval(list, iv(10, 12))).toBe(false)
  })
})
