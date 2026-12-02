import { mulberry32, randInt } from '../../../test/prng'
import { sessionPlans } from '../sessions'

const plans = (need: number, over: Partial<Parameters<typeof sessionPlans>[0]> = {}) =>
  sessionPlans({ need, min: 30, allowSplit: true, exceptionAllowed: need < 30, ...over })
const sum = (p: number[]) => p.reduce((a, b) => a + b, 0)

describe('FR-012 session distributions (SPEC §4.2 session rules)', () => {
  it('offers one continuous session and several split distributions for an eight-hour task', () => {
    const got = plans(480)
    expect(got).toContainEqual([480])
    expect(got).toContainEqual([240, 240])
    expect(got).toContainEqual([120, 120, 120, 120])
    expect(got.every((p) => sum(p) === 480)).toBe(true)
    expect(got.length).toBeLessThanOrEqual(12)
  })

  it('never splits a task that does not allow it', () => {
    expect(plans(480, { allowSplit: false })).toEqual([[480]])
    expect(plans(95, { allowSplit: false })).toEqual([[95]])
  })

  it('respects the maximum session length, so a long task needs several sessions', () => {
    const got = plans(480, { max: 120 })
    expect(got).not.toContainEqual([480])
    expect(got.every((p) => p.every((s) => s <= 120))).toBe(true)
    expect(got).toContainEqual([120, 120, 120, 120])
    expect(plans(100, { max: 60, allowSplit: false })).toEqual([])
  })

  it('never makes a session shorter than the minimum, so there are no tiny final fragments', () => {
    for (const need of [30, 35, 45, 50, 65, 70, 95, 100, 130, 485]) {
      for (const p of plans(need, { min: 30 })) expect(Math.min(...p), `need ${String(need)} plan ${p.join('+')}`).toBeGreaterThanOrEqual(30)
    }
    expect(plans(70)).not.toContainEqual([30, 30, 10])
    expect(plans(65)).toContainEqual([30, 35])
  })

  it('keeps exact durations: lengths are whole minutes and always sum to the need', () => {
    for (const need of [137, 100, 61, 485]) {
      for (const p of plans(need)) {
        expect(sum(p)).toBe(need)
        expect(p.every((x) => Number.isInteger(x) && x >= 30)).toBe(true)
      }
    }
    expect(plans(50)).toEqual([[50]])
    expect(plans(7, { exceptionAllowed: true })).toEqual([[7]])
  })
  it('still offers the quarter-hour distributions first when they exist', () => {
    const got = plans(480)
    expect(got).toContainEqual([240, 240])
    expect(got).toContainEqual([120, 120, 120, 120])
  })
  it('allows a need below the minimum only as one session, and only when the exception applies', () => {
    expect(plans(20)).toEqual([[20]])
    expect(plans(20, { exceptionAllowed: false })).toEqual([])
    expect(plans(20, { max: 15 })).toEqual([])
  })

  it('finds two 50-minute sessions for a 100-minute task with a 45 to 50 minute session range', () => {
    expect(plans(100, { min: 45, max: 50 })).toEqual([[50, 50]])
    expect(plans(95, { min: 45, max: 50 })).toContainEqual([48, 47])
    expect(plans(140, { min: 45, max: 50 })).toContainEqual([47, 47, 46])
  })
  it('returns nothing only when no whole-minute distribution exists at all', () => {
    expect(plans(80, { min: 45, max: 50 })).toEqual([])
    expect(plans(101, { min: 51, max: 50 })).toEqual([])
    expect(plans(40, { min: 45 })).toEqual([])
  })
  it('offers balanced exact divisions of the need, remainder minutes in the first sessions', () => {
    const got = plans(100, { min: 30, max: 40 })
    expect(got).toContainEqual([34, 33, 33])
    expect(plans(101, { min: 30, max: 60 })).toContainEqual([51, 50])
  })
  it('offers maximum-length-first distributions that rebalance a too-short remainder', () => {
    expect(plans(130, { min: 40, max: 60 })).toContainEqual([50, 40, 40])
    expect(plans(130, { min: 30, max: 60 })).toContainEqual([60, 40, 30])
  })
  it('offers a distribution that fits the free runs exactly when run lengths are given', () => {
    const got = plans(100, { min: 30, max: 60, runLengths: [47, 53, 200] })
    expect(got).toContainEqual([47, 53])
    expect(got[0]).toEqual([47, 53])
    // Runs too short for the minimum are skipped.
    expect(plans(100, { min: 30, max: 60, runLengths: [20, 60, 40] })[0]).toEqual([60, 40])
  })
  it('stays within the distribution cap whatever the inputs', () => {
    expect(plans(480, { runLengths: [47, 53, 61, 90, 100, 25] }).length).toBeLessThanOrEqual(12)
  })
  it('adds requested extra session counts, within the distribution cap', () => {
    const got = plans(480, { extraCounts: [8] })
    expect(got.some((p) => p.length === 8)).toBe(true)
    expect(got.length).toBeLessThanOrEqual(12)
  })

  it('is deterministic and every plan is valid on random inputs', () => {
    const rng = mulberry32(99)
    for (let i = 0; i < 300; i++) {
      const need = randInt(rng, 1, 700)
      const min = [15, 30, 45, 60][randInt(rng, 0, 3)] as number
      const max = rng() < 0.4 ? [60, 90, 120, 240][randInt(rng, 0, 3)] : undefined
      const rules = { need, min, ...(max === undefined ? {} : { max }), allowSplit: rng() < 0.7, exceptionAllowed: need < min }
      const a = sessionPlans(rules)
      expect(sessionPlans(rules)).toEqual(a)
      for (const p of a) {
        expect(sum(p)).toBe(need)
        if (max !== undefined) expect(Math.max(...p)).toBeLessThanOrEqual(max)
        if (p.length > 1) expect(Math.min(...p)).toBeGreaterThanOrEqual(min)
        if (!rules.allowSplit) expect(p).toHaveLength(1)
        expect(p.every((x) => Number.isInteger(x) && x > 0)).toBe(true)
      }
    }
  })
})
