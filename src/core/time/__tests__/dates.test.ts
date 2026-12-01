import { addDaysToLocalDate, instantFromLocal, localDateOf, localTimeOf, startOfWeek, weekdayOf } from '../dates'

const CHI = 'America/Chicago'

describe('zone-aware date helpers', () => {
  it('converts a Chicago local time to a UTC instant', () => {
    expect(instantFromLocal('2026-11-30', '08:00', CHI)).toBe('2026-11-30T14:00:00.000Z')
  })

  it('treats 24:00 as the next day 00:00', () => {
    expect(instantFromLocal('2026-12-06', '24:00', CHI)).toBe('2026-12-07T06:00:00.000Z')
  })

  it('shifts a nonexistent spring-forward time forward by the gap', () => {
    expect(instantFromLocal('2026-03-08', '02:30', CHI)).toBe('2026-03-08T08:30:00.000Z')
  })

  it('reads the first 01:30 on fall-back day as CDT', () => {
    expect(localTimeOf('2026-11-01T06:30:00.000Z', CHI)).toBe('01:30')
    expect(localTimeOf('2026-11-01T07:30:00.000Z', CHI)).toBe('01:30')
  })

  it('returns the local date of an instant in a zone', () => {
    expect(localDateOf('2026-12-01T05:30:00.000Z', CHI)).toBe('2026-11-30')
    expect(localDateOf('2026-12-01T06:00:00.000Z', CHI)).toBe('2026-12-01')
  })

  it('adds days across month and year boundaries', () => {
    expect(addDaysToLocalDate('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysToLocalDate('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('returns weekday numbers with Sunday as 0', () => {
    expect(weekdayOf('2026-11-29')).toBe(0)
    expect(weekdayOf('2026-11-30')).toBe(1)
  })

  it('finds the start of the week for Sunday and Monday starts', () => {
    expect(startOfWeek('2026-12-02', 0)).toBe('2026-11-29')
    expect(startOfWeek('2026-12-02', 1)).toBe('2026-11-30')
    expect(startOfWeek('2026-11-29', 1)).toBe('2026-11-23')
  })
})
