import { mulberry32 } from '../../../test/prng'
import { generateCandidatesFor } from '../generate'
import type { GeneratedCandidate, GenerationResult } from '../types'
import { BASE_MS, bruteForceFeasible, constructValidSchedule, isValidPartialSchedule, isValidSchedule, randomSpec, toSnapshot, type RSpec, type Range, type Sessions } from './referenceModel'

const NOW = new Date(BASE_MS)
const minuteOf = (iso: string) => (Date.parse(iso) - BASE_MS) / 60_000

function run(spec: RSpec): GenerationResult {
  const r = generateCandidatesFor(toSnapshot(spec), NOW, { mode: 'keep' })
  if (!r.ok) throw new Error(JSON.stringify(r.error))
  return r.value
}
function sessionsOf(c: GeneratedCandidate): Sessions {
  return new Map(c.allocations.map((a) => [a.taskId, a.newBlocks.map((b) => [minuteOf(b.start), minuteOf(b.end)] as Range)]))
}

describe('FR-011 every generated candidate is valid under the independent minute-level reference rules', () => {
  it('on 250 random workloads built around a known valid schedule (minute-level busy time)', () => {
    let instances = 0
    let withComplete = 0
    for (let seed = 1; seed <= 250; seed++) {
      const rng = mulberry32(seed * 7919)
      const raw = randomSpec(rng, { grid: 15, days: 2, maxTasks: 4, busyGrid: 1 })
      const { spec } = constructValidSchedule(rng, raw, { allowOdd: false })
      if (spec.tasks.length === 0) continue
      instances += 1
      const result = run(spec)
      for (const c of result.candidates) {
        const sessions = sessionsOf(c)
        expect(isValidPartialSchedule(spec, sessions), `seed ${String(seed)} ${c.strategy}/${c.ordering}`).toBe(true)
        if (c.complete) expect(isValidSchedule(spec, sessions), `seed ${String(seed)} complete`).toBe(true)
      }
      if (result.candidates.some((c) => c.complete)) withComplete += 1
    }
    // A valid schedule exists for each instance. The bounded search is not complete, so measure how often it finds one.
    expect(instances).toBeGreaterThan(150)
    expect(withComplete / instances).toBeGreaterThan(0.8)
  })

  it('on 300 tiny instances: a complete candidate implies exhaustive search finds a schedule, and the miss rate is small', () => {
    let feasible = 0
    let missed = 0
    let infeasible = 0
    for (let seed = 1; seed <= 300; seed++) {
      const rng = mulberry32(seed * 104729)
      const raw = randomSpec(rng, { grid: 15, days: 1, maxTasks: 3 })
      const spec: RSpec = { ...raw, tasks: raw.tasks.map((t, i) => ({ ...t, duration: 15 * (1 + ((seed + i * 3) % 6)) })) }
      const result = run(spec)
      for (const c of result.candidates) expect(isValidPartialSchedule(spec, sessionsOf(c)), `tiny seed ${String(seed)}`).toBe(true)
      const found = result.candidates.some((c) => c.complete)
      if (bruteForceFeasible(spec)) {
        feasible += 1
        if (!found) missed += 1
      } else {
        infeasible += 1
        expect(found, `seed ${String(seed)}: a "complete" candidate for an instance with no valid schedule`).toBe(false)
        expect(result.claims.feasibleFound).toBe(false)
      }
    }
    expect(feasible).toBeGreaterThan(40)
    expect(infeasible).toBeGreaterThan(40)
    expect(missed / feasible).toBeLessThan(0.1)
  })
})

describe('FR-011 determinism of the randomized generation', () => {
  it('returns identical results on repeated runs', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = mulberry32(seed * 31)
      const { spec } = constructValidSchedule(rng, randomSpec(rng, { grid: 15, days: 2, maxTasks: 4, busyGrid: 1 }), { allowOdd: true })
      if (spec.tasks.length === 0) continue
      expect(JSON.stringify(run(spec))).toBe(JSON.stringify(run(spec)))
    }
  })
})
