import { createEmptySnapshot } from '../../model/defaults'
import { setDensity, setWeekStartsOn } from '../preferences'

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
