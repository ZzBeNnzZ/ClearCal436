import { buildWorkload, WORKLOAD_NOW } from './workloads'
import { generateCandidatesFor } from '../generate'
import { SCHEDULING } from '../constants'

describe('AT-38 node caps hold on larger, overloaded workloads (benchmark sizes run only on request)', () => {
  it.each([
    ['overloaded', 20],
    ['adversarial', 40],
  ] as const)('%s with %i tasks stays within the per-run and global node limits', (kind, n) => {
    const { snapshot, request } = buildWorkload(kind, n)
    const r = generateCandidatesFor(snapshot, WORKLOAD_NOW, request)
    if (!r.ok) throw new Error(JSON.stringify(r.error))
    expect(r.value.search.nodes).toBeLessThanOrEqual(SCHEDULING.limits.nodesGlobal)
    for (const run of r.value.search.runs) expect(run.nodes).toBeLessThanOrEqual(SCHEDULING.limits.nodesPerRun)
    expect(r.value.search.runs.length).toBeLessThanOrEqual(SCHEDULING.limits.maxRuns)
    expect(r.value.claims.feasibleFound).toBe(false)
  }, 60_000)
})
