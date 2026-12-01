import { createEmptySnapshot } from '../../model/defaults'
import { setDensity, setWeekStartsOn, setSchedulingWindows, validateWindows } from '../preferences'

describe('preference commands', () => {
  it('sets the density without mutating the input snapshot', () => {
    const before = createEmptySnapshot('UTC')
    const result = setDensity('detailed')(before)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.preferences.density).toBe('detailed')
    expect(before.preferences.density).toBe('minimal')
  })

  it('keeps the revision unchanged (the repository assigns revisions)', () => {
    const before = createEmptySnapshot('UTC')
    const result = setWeekStartsOn(1)(before)
    expect(result.ok && result.value.revision).toBe(0)
    expect(result.ok && result.value.preferences.weekStartsOn).toBe(1)
  })
})

describe('AT-11 scheduling windows', () => {
  it('accepts midnight and validates days, chronological times and optional date bounds', () => {
    expect(validateWindows([{ daysOfWeek: [0], startTime: '07:00', endTime: '24:00' }])).toEqual({})
    expect(validateWindows([{ daysOfWeek: [], startTime: '10:00', endTime: '09:00', startDate: '2026-12-02', endDate: '2026-12-01' }])).toMatchObject({
      '0.daysOfWeek': 'Choose at least one day',
      '0.endTime': 'End time must be after start time',
      '0.endDate': 'End date must be on or after start date',
    })
    expect(validateWindows([{ daysOfWeek: [1], startTime: '07:00', endTime: '24:00', startDate: '2026-02-30' }])).toHaveProperty('0.startDate')
  })

  it('rejects saving no scheduling windows', () => {
    expect(setSchedulingWindows([])(createEmptySnapshot('UTC')).ok).toBe(false)
  })
})
