import type { Id } from '../model/types'
import type { Interval } from '../time/intervals'
import { SCHEDULING } from './constants'
import { alignUp, canHost } from './grid'
import { FlowNetwork } from './maxflow'
import type { CriticalSet, EligibleTask, FeasibilityAnalysis, FeasibilityDiagnostic, SchedulingContext, TaskFeasibility } from './types'

/**
 * Feasibility analysis by a SOUND RELAXATION (ADR-068).
 *
 * Soundness: every valid schedule satisfies each condition below, so a violated condition proves that no valid schedule
 * exists. The converse is never claimed: a relaxation that passes proves nothing, and only an independently validated
 * candidate (a later step) establishes feasibility. The status therefore is `infeasible-proven` or `unknown`.
 *
 * Relaxed model R: tasks are divisible at the minute, there are no grid-alignment losses, and capacities are the exact
 * lengths of the free intervals. Per-task necessary conditions that ARE enforced (all minute-exact):
 *  - exact usable minutes (windows, earliest start, deadline, busy time, preserved blocks);
 *  - one session needs one free run that can host it from a grid start;
 *  - split sessions each need a run that can host the minimum session, so only such runs supply time;
 *  - session counts: some k with k*min <= need <= k*max (not the 15-minute search discretization);
 *  - tasks whose deadline lies beyond the horizon are never judged on the clipped time.
 * The shared-time condition is a transportation max-flow over elementary intervals, so time is never counted
 * independently for competing tasks.
 */

const MS = 60_000
const INF = Number.MAX_SAFE_INTEGER / 4

const sumMs = (list: readonly Interval[]) => list.reduce((total, i) => total + (i.end - i.start), 0)
const minutes = (ms: number) => ms / MS
const byId = (a: Id, b: Id) => (a < b ? -1 : a > b ? 1 : 0)

interface TaskModel {
  task: EligibleTask
  targetMs: number
  usableMs: number
  horizonLimited: boolean
  singleSession: boolean
  /** Runs that may supply this task in the flow. */
  supply: Interval[]
  maxPossibleMs: number
  proofs: FeasibilityDiagnostic[]
}

function model(t: EligibleTask): TaskModel {
  const id = t.task.id
  const targetMs = t.targetMinutes * MS
  const usableMs = sumMs(t.usable)
  const minS = t.minSession
  const maxS = t.maxSession
  const horizonLimited = t.beyondHorizon
  const singleSession = !t.task.allowSplit || t.targetMinutes < minS
  // A non-splittable task that already has several movable blocks (placed by hand) makes no single-session claims.
  const single = t.movableBlocks.length <= 1
  const proofs: FeasibilityDiagnostic[] = []
  const proof = (code: FeasibilityDiagnostic['code'], details: Record<string, number | string>) => proofs.push({ code, certainty: 'proven', taskIds: [id], details })

  // Session-bound conditions do not depend on free time, so they hold even beyond the horizon.
  let configProof = false
  if (singleSession && single) {
    if (maxS !== undefined && t.targetMinutes > maxS) {
      proof('incompatible-session-constraints', { reason: 'max-below-need', needMinutes: t.targetMinutes, maxSession: maxS })
      configProof = true
    }
  } else if (!singleSession) {
    if (maxS !== undefined && maxS < minS) {
      proof('incompatible-session-constraints', { reason: 'min-exceeds-max', needMinutes: t.targetMinutes, minSession: minS, maxSession: maxS })
      configProof = true
    } else {
      const kMin = maxS === undefined ? 1 : Math.ceil(t.targetMinutes / maxS)
      const kMax = Math.floor(t.targetMinutes / minS)
      if (kMin > kMax && maxS !== undefined) {
        proof('incompatible-session-constraints', { reason: 'no-distribution', needMinutes: t.targetMinutes, minSession: minS, maxSession: maxS })
        configProof = true
      }
    }
  }

  const hostable = (length: number) => t.usable.filter((run) => canHost(run, length))
  let supply: Interval[] = []
  if (!horizonLimited) {
    if (singleSession && single) supply = hostable(t.targetMinutes)
    else if (!singleSession) supply = hostable(minS)
    else supply = t.usable

    if (usableMs === 0) {
      proof('no-usable-time', {})
    } else if (usableMs < targetMs) {
      proof('insufficient-total-time', { needMinutes: t.targetMinutes, usableMinutes: minutes(usableMs) })
    } else if (singleSession && single && supply.length === 0) {
      const longest = Math.max(0, ...t.usable.map((run) => run.end - alignUp(run.start)))
      proof('insufficient-uninterrupted-time', { needMinutes: t.targetMinutes, longestRunMinutes: minutes(longest) })
    } else if (!singleSession && sumMs(supply) < targetMs) {
      proof('sessions-too-short', { needMinutes: t.targetMinutes, eligibleMinutes: minutes(sumMs(supply)), minSession: minS })
    }
  }

  let maxPossibleMs: number
  if (horizonLimited) maxPossibleMs = targetMs
  else if (configProof || usableMs === 0) maxPossibleMs = 0
  else if (singleSession && single) maxPossibleMs = supply.length > 0 ? targetMs : 0
  else if (singleSession) maxPossibleMs = Math.min(targetMs, usableMs)
  else maxPossibleMs = Math.min(targetMs, sumMs(supply))

  return { task: t, targetMs, usableMs, horizonLimited, singleSession, supply, maxPossibleMs, proofs }
}

interface TransportTask {
  id: Id
  /** Source capacity: the most this task may receive. */
  supplyMs: number
  runs: Interval[]
}

interface Transport {
  flowMs: number
  demandMs: number
  critical: { taskIds: Id[]; demandMs: number; capacityMs: number } | null
  intervals: number
  edges: number
}

/** Max-flow over the elementary intervals shared by the tasks' runs: source -> task -> interval -> sink. */
function solveTransport(tasks: readonly TransportTask[]): Transport {
  const demandMs = tasks.reduce((total, t) => total + t.supplyMs, 0)
  const points = [...new Set(tasks.flatMap((t) => t.runs.flatMap((r) => [r.start, r.end])))].sort((a, b) => a - b)
  const pointers = tasks.map(() => 0)
  const elementary: { start: number; end: number; tasks: number[] }[] = []
  for (let i = 0; i + 1 < points.length; i++) {
    const start = points[i] as number
    const end = points[i + 1] as number
    const covering: number[] = []
    tasks.forEach((t, ti) => {
      let p = pointers[ti] as number
      while (p < t.runs.length && (t.runs[p] as Interval).end <= start) p += 1
      pointers[ti] = p
      const run = t.runs[p]
      if (run && run.start <= start && end <= run.end) covering.push(ti)
    })
    if (covering.length > 0) elementary.push({ start, end, tasks: covering })
  }

  const source = 0
  const sink = 1
  const network = new FlowNetwork(2 + tasks.length + elementary.length)
  let edges = 0
  tasks.forEach((t, ti) => {
    network.addEdge(source, 2 + ti, t.supplyMs)
    edges += 1
  })
  elementary.forEach((e, ei) => {
    const node = 2 + tasks.length + ei
    for (const ti of e.tasks) {
      network.addEdge(2 + ti, node, INF)
      edges += 1
    }
    network.addEdge(node, sink, e.end - e.start)
    edges += 1
  })
  const flowMs = network.maxFlow(source, sink)

  let critical: Transport['critical'] = null
  if (flowMs < demandMs) {
    const side = network.sourceSide(source)
    const taskIds: Id[] = []
    let setDemand = 0
    tasks.forEach((t, ti) => {
      if (side[2 + ti]) {
        taskIds.push(t.id)
        setDemand += t.supplyMs
      }
    })
    let capacity = 0
    elementary.forEach((e, ei) => {
      if (side[2 + tasks.length + ei]) capacity += e.end - e.start
    })
    critical = { taskIds, demandMs: setDemand, capacityMs: capacity }
  }
  return { flowMs, demandMs, critical, intervals: elementary.length, edges }
}

export function analyzeFeasibility(ctx: SchedulingContext): FeasibilityAnalysis {
  const models = ctx.tasks.map(model)
  const diagnostics: FeasibilityDiagnostic[] = []

  for (const e of ctx.excluded) {
    if (e.reason === 'deadline-passed') diagnostics.push({ code: 'deadline-passed', certainty: 'proven', taskIds: [e.taskId] })
  }
  for (const m of models) {
    diagnostics.push(...m.proofs)
    if (m.horizonLimited) {
      diagnostics.push({ code: 'beyond-horizon', certainty: 'not-analyzed', taskIds: [m.task.task.id], details: { searchedUntil: ctx.horizon.end } })
    } else if (m.proofs.length === 0 && m.usableMs < SCHEDULING.analysis.tightSupplyRatio * m.targetMs) {
      diagnostics.push({ code: 'tight-supply', certainty: 'heuristic', taskIds: [m.task.task.id], details: { usableMinutes: minutes(m.usableMs), needMinutes: m.task.targetMinutes } })
    }
  }

  const modelled = models.filter((m) => !m.horizonLimited)
  const withoutProof = modelled.filter((m) => m.proofs.length === 0)
  const id = (m: TaskModel) => m.task.task.id

  const joint = solveTransport(withoutProof.map((m) => ({ id: id(m), supplyMs: m.targetMs, runs: m.supply })))
  const coverage = solveTransport(modelled.map((m) => ({ id: id(m), supplyMs: m.maxPossibleMs, runs: m.supply })))

  let critical: CriticalSet | null = null
  if (joint.critical) {
    const c = joint.critical
    critical = { taskIds: c.taskIds, demandMinutes: minutes(c.demandMs), capacityMinutes: minutes(c.capacityMs), deficitMinutes: minutes(c.demandMs - c.capacityMs) }
    if (c.taskIds.length >= 2) {
      diagnostics.push({
        code: 'competing-tasks',
        certainty: 'proven',
        taskIds: c.taskIds,
        details: { demandMinutes: critical.demandMinutes, capacityMinutes: critical.capacityMinutes, deficitMinutes: critical.deficitMinutes },
      })
    }
  }

  const demandMs = modelled.reduce((total, m) => total + m.targetMs, 0)
  const individuallyProven = modelled.filter((m) => m.proofs.length > 0)
  const provenBy: FeasibilityAnalysis['provenBy'] = []
  if (individuallyProven.length > 0) provenBy.push('task')
  if (joint.critical) provenBy.push('batch')

  const tasks: TaskFeasibility[] = models.map((m) => ({
    taskId: id(m),
    targetMinutes: m.task.targetMinutes,
    previouslyAllocatedMinutes: m.task.minutesBefore,
    usableMinutes: minutes(m.usableMs),
    maxPossibleMinutes: minutes(m.maxPossibleMs),
    horizonLimited: m.horizonLimited,
    singleSession: m.singleSession,
    status: m.proofs.length > 0 ? 'infeasible-proven' : 'unknown',
  }))

  const rank = (d: FeasibilityDiagnostic) => ['deadline-passed', 'no-usable-time', 'insufficient-total-time', 'insufficient-uninterrupted-time', 'sessions-too-short', 'incompatible-session-constraints', 'competing-tasks', 'beyond-horizon', 'tight-supply'].indexOf(d.code)
  diagnostics.sort((a, b) => rank(a) - rank(b) || byId(a.taskIds.join(','), b.taskIds.join(',')))

  return {
    status: provenBy.length > 0 ? 'infeasible-proven' : 'unknown',
    provenBy,
    nothingToSchedule: ctx.tasks.length === 0,
    mode: ctx.mode,
    tasks,
    excluded: ctx.excluded,
    diagnostics,
    batch: {
      modelledTaskIds: modelled.map(id),
      outsideHorizonTaskIds: models.filter((m) => m.horizonLimited).map(id),
      individuallyProvenTaskIds: individuallyProven.map(id),
      demandMinutes: minutes(demandMs),
      amongFeasible: {
        taskIds: withoutProof.map(id),
        demandMinutes: minutes(joint.demandMs),
        relaxedMaxMinutes: minutes(joint.flowMs),
        deficitMinutes: minutes(joint.demandMs - joint.flowMs),
        critical,
      },
      coverageUpperBoundMinutes: minutes(coverage.flowMs),
      unavoidableShortfallMinutes: minutes(demandMs - coverage.flowMs),
    },
    stats: { elementaryIntervals: joint.intervals + coverage.intervals, edges: joint.edges + coverage.edges, flowRuns: 2 },
  }
}
