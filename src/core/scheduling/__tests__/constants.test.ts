import { GRID_MS, SCHEDULING } from '../constants'

describe('AT-40 centralized, documented scheduling constants', () => {
  it('defines the approved grid, horizon, session defaults and task cap', () => {
    expect(SCHEDULING.gridMinutes).toBe(15)
    expect(GRID_MS).toBe(15 * 60_000)
    expect(SCHEDULING.horizonDays).toBe(182)
    expect(SCHEDULING.defaultMinSessionMinutes).toBe(30)
    expect(SCHEDULING.maxEligibleTasks).toBe(60)
  })

  it('defines the approved deterministic search limits', () => {
    const l = SCHEDULING.limits
    expect(l).toMatchObject({ branch: 3, nodesPerRun: 3000, nodesGlobal: 30000, placementsPerTask: 24, distributionsPerTask: 12, candidatesMin: 3, candidatesMax: 5, adjustmentProbes: 6, adjustmentProbeNodes: 2000 })
    expect(l.sessionCounts).toBe(6)
    expect(l.leavesPerRun).toBe(25)
    expect(l.maxDiscrepancy).toBe(2)
    expect(l.discrepancy2TaskLimit).toBe(12)
    expect(l.nodesPerRun * l.maxRuns).toBeLessThanOrEqual(l.nodesGlobal)
  })

  it('orders coverage and ordering weights by priority', () => {
    const c = SCHEDULING.coverageWeight
    expect(c).toEqual({ high: 4, medium: 3, low: 2, unlisted: 1 })
    const o = SCHEDULING.orderingWeight
    expect(o.high).toBeGreaterThan(o.medium)
    expect(o.medium).toBeGreaterThan(o.low)
    expect(o.low).toBe(o.unlisted)
    expect(SCHEDULING.nonSplittableOrderingMultiplier).toBe(1.25)
  })

  it('has composite ranking weights that sum to one and a documented diversity threshold', () => {
    const w = SCHEDULING.scoring.compositeWeights
    expect(w.early + w.fragmentation + w.balance + w.breathingRoom).toBeCloseTo(1, 10)
    const r = SCHEDULING.scoring.compositeWeightsReorganize
    expect(r.early + r.fragmentation + r.balance + r.breathingRoom + r.change).toBeCloseTo(1, 10)
    expect(r.change).toBeGreaterThan(0)
    expect(SCHEDULING.diversity).toEqual({ minMinutes: 60, fraction: 0.1, sessionCountMinutes: 30 })
    expect(SCHEDULING.scoring.fragmentationDayWeight).toBe(0.1)
    expect(SCHEDULING.scoring.overloadWeight).toBe(2)
    expect(SCHEDULING.scoring.displacementHoursDivisor).toBe(168)
    expect(SCHEDULING.scoring).toMatchObject({ bufferMinutes: 15, softDailyCapMinutes: 360 })
  })

  it('documents the heuristic tight-supply ratio', () => {
    expect(SCHEDULING.analysis.tightSupplyRatio).toBe(1.5)
  })

  it('is frozen so a stray assignment cannot change behavior', () => {
    expect(Object.isFrozen(SCHEDULING)).toBe(true)
    expect(Object.isFrozen(SCHEDULING.limits)).toBe(true)
    expect(Object.isFrozen(SCHEDULING.scoring.compositeWeights)).toBe(true)
  })
})
