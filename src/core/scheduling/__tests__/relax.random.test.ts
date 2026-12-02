import { mulberry32, randInt } from '../../../test/prng'
import { buildContext } from '../context'
import { analyzeFeasibility } from '../relax'
import type { FeasibilityAnalysis, ScheduleRequest } from '../types'
import { BASE_MS, bruteForceFeasible, constructValidSchedule, isValidSchedule, randomSpec, toSnapshot, usableMask, type RSpec, type Range, type Sessions } from './referenceModel'

const NOW = new Date(BASE_MS)

function analyze(spec: RSpec, request: ScheduleRequest, blocks: { taskId: string; range: Range }[] = []): FeasibilityAnalysis {
  const ctx = buildContext(toSnapshot(spec, blocks), NOW, request)
  if (!ctx.ok) throw new Error(JSON.stringify(ctx.error))
  return analyzeFeasibility(ctx.value)
}
const provenDiagnostics = (a: FeasibilityAnalysis) => a.diagnostics.filter((d) => d.certainty === 'proven')

function expectNoFalseProof(a: FeasibilityAnalysis, label: string) {
  expect(a.status, label).not.toBe('infeasible-proven')
  expect(provenDiagnostics(a), label).toEqual([])
  expect(a.batch.amongFeasible.deficitMinutes, label).toBe(0)
  expect(a.batch.unavoidableShortfallMinutes, label).toBe(0)
}

describe('FR-011 the relaxation never falsely proves infeasibility for a valid schedule (constructive, minute-level, UTC)', () => {
  const seeds = Array.from({ length: 250 }, (_, i) => i + 1)

  it.each(['keep', 'keep-existing', 'reorganize'] as const)('%s: a schedule built by construction is never proven impossible', (variant) => {
    let analysed = 0
    for (const seed of seeds) {
      const rng = mulberry32(seed * 7919)
      // Busy time on whole minutes makes most free intervals off-grid, which is where rounding mistakes would hide.
      const raw = randomSpec(rng, { grid: 15, days: 2, maxTasks: 4, busyGrid: 1 })
      const { spec, sessions } = constructValidSchedule(rng, raw, { allowOdd: true })
      if (spec.tasks.length === 0) continue
      // The generated schedule must itself satisfy the independent rules, or the test would prove nothing.
      expect(isValidSchedule(spec, sessions), `seed ${String(seed)} reference schedule`).toBe(true)
      const blocks: { taskId: string; range: Range }[] = []
      for (const [taskId, list] of sessions) {
        list.forEach((range, i) => {
          if (variant === 'reorganize' || (variant === 'keep-existing' && i % 2 === 0)) blocks.push({ taskId, range })
        })
      }
      const a = analyze(spec, { mode: variant === 'reorganize' ? 'reorganize' : 'keep' }, blocks)
      expectNoFalseProof(a, `${variant} seed ${String(seed)}`)
      analysed += 1
    }
    expect(analysed).toBeGreaterThan(150)
  })
})

describe('FR-011 exhaustive grid search agrees: any instance with a valid schedule is never proven impossible', () => {
  it('checks 400 tiny random instances against a brute-force reference', () => {
    let feasible = 0
    let infeasible = 0
    let provenAmongInfeasible = 0
    for (let seed = 1; seed <= 400; seed++) {
      const rng = mulberry32(seed * 104729)
      const raw = randomSpec(rng, { grid: 15, days: 1, maxTasks: 3 })
      const spec: RSpec = { ...raw, tasks: raw.tasks.map((t, i) => ({ ...t, duration: 15 * (1 + ((seed + i * 3) % 6)) })) }
      const a = analyze(spec, { mode: 'keep' })
      if (bruteForceFeasible(spec)) {
        feasible += 1
        expectNoFalseProof(a, `tiny seed ${String(seed)}`)
      } else {
        infeasible += 1
        if (a.status === 'infeasible-proven') provenAmongInfeasible += 1
      }
    }
    // The test must not be vacuous: both kinds of instance occur, and the analysis proves a good share of the impossible ones.
    expect(feasible).toBeGreaterThan(40)
    expect(infeasible).toBeGreaterThan(40)
    expect(provenAmongInfeasible).toBeGreaterThan(10)
  })
})

describe('FR-011 the relaxed maximum flow equals the independent Hall deficiency of the transportation problem', () => {
  it('matches the subset-enumeration reference on 300 random shared-time workloads', () => {
    let violated = 0
    for (let seed = 1; seed <= 300; seed++) {
      const rng = mulberry32(seed * 15485863)
      const raw = randomSpec(rng, { grid: 15, days: 2, maxTasks: 6 })
      // Freely splittable tasks with a one-grid-step minimum make every usable run eligible, so supply is the exact usable time.
      const spec: RSpec = {
        ...raw,
        tasks: raw.tasks.map((t, i) => {
          const { maxSession: _max, ...rest } = t
          return { ...rest, allowSplit: true, minSession: 15, duration: 15 * (1 + ((seed * 7 + i * 5) % 16)) }
        }),
      }
      const a = analyze(spec, { mode: 'keep' })
      const ids = a.batch.amongFeasible.taskIds
      const tasks = spec.tasks.filter((t) => ids.includes(t.id))
      const masks = tasks.map((t) => usableMask(spec, t))
      const measure = (subset: number[]) => {
        let minutes = 0
        for (let m = 0; m < spec.days * 1440; m++) if (subset.some((i) => masks[i]?.[m])) minutes += 1
        return minutes
      }
      const demand = (subset: number[]) => subset.reduce((sum, i) => sum + (tasks[i]?.duration ?? 0), 0)
      let maxDeficiency = 0
      for (let bits = 1; bits < 1 << tasks.length; bits++) {
        const subset = tasks.map((_, i) => i).filter((i) => bits & (1 << i))
        maxDeficiency = Math.max(maxDeficiency, demand(subset) - measure(subset))
      }
      const total = demand(tasks.map((_, i) => i))
      expect(a.batch.amongFeasible.deficitMinutes, `seed ${String(seed)}`).toBe(maxDeficiency)
      expect(a.batch.amongFeasible.relaxedMaxMinutes, `seed ${String(seed)}`).toBe(total - maxDeficiency)
      const critical = a.batch.amongFeasible.critical
      if (maxDeficiency > 0) {
        violated += 1
        const subset = tasks.map((t, i) => (critical?.taskIds.includes(t.id) ? i : -1)).filter((i) => i >= 0)
        expect(demand(subset) - measure(subset), `seed ${String(seed)} critical set`).toBe(maxDeficiency)
        expect(critical?.demandMinutes).toBe(demand(subset))
        expect(critical?.capacityMinutes).toBe(measure(subset))
      } else {
        expect(critical).toBeNull()
      }
    }
    expect(violated).toBeGreaterThan(20)
  })
})

describe('AT-39 exactly packed free runs are never rounded away', () => {
  it('a need that fills a free run to its off-grid end is never proven impossible (split and non-split, 300 seeds)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = mulberry32(seed * 2654435761)
      const start = randInt(rng, 0, 80) * 15
      const length = randInt(rng, 1, 200)
      const split = seed % 2 === 0
      const spec: RSpec = {
        days: 1,
        windows: [[0, 1440]],
        busy: ([[0, start], [start + length, 1440]] as Range[]).filter((r) => r[1] > r[0]),
        tasks: [{ id: 't', priority: 'unlisted', allowSplit: split, minSession: 1, duration: length, deadline: 1440 }],
      }
      const sessions: Sessions = new Map([['t', [[start, start + length]]]])
      // The tiny task is one session from a grid point to the run's end, which is valid by the independent rules.
      expect(isValidSchedule({ ...spec, tasks: spec.tasks.map((t) => ({ ...t, minSession: Math.min(length, 30) })) }, sessions)).toBe(true)
      expectNoFalseProof(analyze(spec, { mode: 'keep' }), `pack seed ${String(seed)} length ${String(length)}`)
    }
  })
})
