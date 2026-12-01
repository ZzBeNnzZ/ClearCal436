import { formatDayHeading, formatMonthYear, formatShortDate, formatTime, formatTimeRange, spokenTimeRange } from '../format'

const CHI = 'America/Chicago'

describe('date formatting', () => {
  it('formats day headings and month labels', () => {
    expect(formatDayHeading('2026-11-30')).toBe('Monday, November 30')
    expect(formatMonthYear(2026, 12)).toBe('December 2026')
    expect(formatShortDate('2026-12-04')).toBe('Fri, Dec 4')
  })

  it('formats times in 12-hour form', () => {
    expect(formatTime('2026-11-30T14:00:00.000Z', CHI)).toBe('8:00 AM')
    expect(formatTime('2026-12-01T06:00:00.000Z', CHI)).toBe('12:00 AM')
    expect(formatTime('2026-11-30T18:00:00.000Z', CHI)).toBe('12:00 PM')
  })

  it('shares the period when both times are AM or both PM', () => {
    expect(formatTimeRange('2026-11-30T14:00:00.000Z', '2026-11-30T17:00:00.000Z', CHI)).toBe('8:00 – 11:00 AM')
    expect(formatTimeRange('2026-12-04T17:30:00.000Z', '2026-12-04T18:15:00.000Z', CHI)).toBe('11:30 AM – 12:15 PM')
  })

  it('spells out ranges for screen readers', () => {
    expect(spokenTimeRange('2026-11-30T14:00:00.000Z', '2026-11-30T17:00:00.000Z', CHI)).toBe('8:00 AM to 11:00 AM')
  })
})
