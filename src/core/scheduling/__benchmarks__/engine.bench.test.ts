import { analyzeFeasibility } from '../relax'
import { buildContext } from '../context'
import { dedupeCanonical } from '../canonical'
import { generateCandidates } from '../generate'
import { selectProposals, type SelectionResult } from '../rank'
import type { GenerationResult } from '../types'
import { buildWorkload, WORKLOAD_NOW, type WorkloadKind } from '../__tests__/workloads'

/**
 * Opt-in benchmark of the scheduling engine (Increment 3, step 3). Run with `npm run bench:scheduling`; skipped in the
 * normal test run. Timing uses wall-clock `performance.now()` for REPORTING ONLY: the search itself is bounded by node
 * counts, never by time, so results do not depend on the machine. Limits are never changed here to improve numbers.
 */
const enabled = import.meta.env.VITE_BENCH === '1'
declare const process: { versions: { node: string }; platform: string; arch: string; stdout: { write: (text: string) => unknown } }

const SIZES = [4, 10, 20, 40, 60]
const KINDS: WorkloadKind[] = ['realistic', 'tight', 'adversarial', 'reorganize', 'overloaded']
const REPEATS = 7

interface Sample {
  prepare: number
  analysis: number
  generation: number
  dedupe: number
  scoreRank: number
  total: number
}
interface Row {
  kind: WorkloadKind
  n: number
  description: string
  samples: Sample[]
  result: GenerationResult
  unique: number
  selection: SelectionResult
}

const stat = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] as number
  return { median: at(0.5), min: sorted[0] as number, max: sorted[sorted.length - 1] as number, mean: values.reduce((a, b) => a + b, 0) / values.length, p95: at(0.95) }
}
const ms = (v: number) => (v < 10 ? v.toFixed(2) : v.toFixed(1))

function measure(kind: WorkloadKind, n: number): Row {
  const w = buildWorkload(kind, n)
  const samples: Sample[] = []
  let result: GenerationResult | undefined
  let unique = 0
  let selection: SelectionResult | undefined
  for (let i = 0; i < REPEATS + 1; i++) {
    const t0 = performance.now()
    const built = buildContext(w.snapshot, WORKLOAD_NOW, w.request)
    const t1 = performance.now()
    if (!built.ok) throw new Error(JSON.stringify(built.error))
    const analysis = analyzeFeasibility(built.value)
    const t2 = performance.now()
    const generated = generateCandidates(built.value, analysis, {}, w.snapshot)
    const t3 = performance.now()
    const deduped = dedupeCanonical(built.value, generated.candidates)
    const t4 = performance.now()
    const selected = selectProposals(built.value, deduped.unique, generated.outstandingNotCovered.length)
    const t5 = performance.now()
    result = generated
    unique = deduped.unique.length
    selection = selected
    if (i > 0) samples.push({ prepare: t1 - t0, analysis: t2 - t1, generation: t3 - t2, dedupe: t4 - t3, scoreRank: t5 - t4, total: t5 - t0 })
  }
  return { kind, n, description: w.description, samples, result: result as GenerationResult, unique, selection: selection as SelectionResult }
}

describe.skipIf(!enabled)('scheduling engine benchmarks', () => {
  it('measures every workload and reports', () => {
    const rows: Row[] = []
    for (const n of SIZES) for (const kind of KINDS) rows.push(measure(kind, n))

    const lines: string[] = []
    lines.push('| workload | tasks | prepare ms | max-flow ms | generation ms | dedupe ms | score + rank ms | total median ms | total p95 ms | total max ms | nodes | pool complete/partial | unique | returned | tier | run limit hit |')
    lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|')
    for (const r of rows) {
      const s = r.result.search
      const hit = s.runs.filter((x) => x.limitReached).length
      const m = (pick: (x: Sample) => number) => ms(stat(r.samples.map(pick)).median)
      lines.push(
        `| ${r.kind} | ${String(r.n)} | ${m((x) => x.prepare)} | ${m((x) => x.analysis)} | ${m((x) => x.generation)} | ${m((x) => x.dedupe)} | ${m((x) => x.scoreRank)} | ${m((x) => x.total)} | ${ms(stat(r.samples.map((x) => x.total)).p95)} | ${ms(stat(r.samples.map((x) => x.total)).max)} | ${String(s.nodes)} | ${String(s.candidatesComplete)}/${String(s.candidatesPartial)} | ${String(r.unique)} | ${String(r.selection.selected.length)} | ${r.selection.tier} | ${String(hit)}/${String(s.runs.length)} |`,
      )
    }
    const detail = rows.map((r) => {
      const total = stat(r.samples.map((x) => x.total))
      return `- ${r.description}: total median ${ms(total.median)} ms, min ${ms(total.min)}, mean ${ms(total.mean)}, p95 ${ms(total.p95)}, max ${ms(total.max)}; analysis status ${r.result.analysis.status}; infeasible proven ${String(r.result.claims.infeasibleProven)}; truncated leaves ${String(r.result.search.leavesTruncated)}; duplicates dropped ${String(r.result.search.duplicatesDropped)}`
    })
    const report = [
      `Environment: node ${process.versions.node}, ${process.platform}/${process.arch}, ${String(navigator.hardwareConcurrency)} logical CPUs, ${String(REPEATS)} measured runs after one warm-up run, single thread.`,
      '',
      ...lines,
      '',
      ...detail,
    ].join('\n')
    process.stdout.write(`\n${report}\n`)
    expect(rows.length).toBe(SIZES.length * KINDS.length)
  }, 1_800_000)
})
