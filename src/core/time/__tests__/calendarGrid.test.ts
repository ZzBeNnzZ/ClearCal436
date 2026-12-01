import { isValidLocalDate, monthGrid, weekDates, weekKey } from '../calendarGrid'

describe('AT-03 calendar grid', () => {
  it('derives 4, 5 or 6 rows from the month', () => {
    expect(monthGrid(2026, 2, 0)).toHaveLength(4)
    expect(monthGrid(2026, 12, 0)).toHaveLength(5)
    expect(monthGrid(2026, 8, 0)).toHaveLength(6)
  })

  it('covers December 2026 from Nov 29 to Jan 2 with Sunday starts', () => {
    const grid = monthGrid(2026, 12, 0)
    expect(grid[0]?.[0]).toBe('2026-11-29')
    expect(grid.at(-1)?.at(-1)).toBe('2027-01-02')
    expect(grid.every((row) => row.length === 7)).toBe(true)
  })

  it('starts on Monday when weeks start on Monday', () => {
    expect(monthGrid(2026, 12, 1)[0]?.[0]).toBe('2026-11-30')
  })

  it('lists the 7 dates of a week and its key', () => {
    expect(weekDates('2026-12-02', 0)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(weekKey('2026-12-02', 0)).toBe('2026-11-29')
  })

  it('validates real calendar dates', () => {
    expect(isValidLocalDate('2026-12-02')).toBe(true)
    expect(isValidLocalDate('2026-02-30')).toBe(false)
    expect(isValidLocalDate('2026-13-01')).toBe(false)
    expect(isValidLocalDate('yesterday')).toBe(false)
  })
})
