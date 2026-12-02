/**
 * Every tunable number of the batch scheduling engine lives here, documented, so it can be reviewed and tuned in
 * one place and tested on its own (SPEC §4, ADR-068 to ADR-070). The values are initial heuristics, not research
 * findings. The object is deeply frozen: nothing can change them at run time.
 */
function deepFreeze<T extends object>(value: T): T {
  for (const child of Object.values(value)) {
    if (typeof child === 'object' && child !== null) deepFreeze(child)
  }
  return Object.freeze(value)
}

export const SCHEDULING = deepFreeze({
  /** Block starts lie on this grid, aligned to the epoch (equal to local quarter hours in every current IANA zone). */
  gridMinutes: 15,
  /** The search horizon ends at the earlier of the latest deadline and local midnight this many days after today. */
  horizonDays: 182,
  /** More eligible tasks than this are refused explicitly; the user must select a subset. */
  maxEligibleTasks: 60,
  /** Minimum session length in minutes when a task does not set `minSessionMinutes` (SPEC §4.2). */
  defaultMinSessionMinutes: 30,

  /** Deterministic search limits. Counters, never wall-clock time, so results are reproducible. */
  limits: {
    /** Ranked placements tried per task at each search node. */
    branch: 3,
    /** Iterative limited-discrepancy search: level 0, 1, then 2 (level 2 only for small task sets). */
    maxDiscrepancy: 2,
    discrepancy2TaskLimit: 12,
    /** Candidate placements evaluated per task per node before ranking. */
    placementsPerTask: 24,
    /** Session distributions considered per task (session counts x distribution styles, whole-minute lengths). */
    distributionsPerTask: 12,
    /** Distinct session counts tried per task (plus any requested extra counts). */
    sessionCounts: 6,
    /** Leaves (complete and partial, separately) kept per run; later ones are dropped and reported. */
    leavesPerRun: 25,
    /** strategies (at most 5) x orderings (2). */
    maxRuns: 10,
    nodesPerRun: 3000,
    nodesGlobal: 30000,
    /** Candidates shown: up to `candidatesMax`. `candidatesMin` is a target, not a promise: fewer meaningful alternatives are returned as they are, never padded. */
    candidatesMin: 3,
    candidatesMax: 5,
    /** Hypothetical re-runs used to verify suggested adjustments. */
    adjustmentProbes: 6,
    adjustmentProbeNodes: 2000,
  },

  /** Weights for coverage: priority-weighted unscheduled minutes (lower total is better). */
  coverageWeight: { high: 4, medium: 3, low: 2, unlisted: 1 },

  /** Task ordering: tightness = need / usable minutes, multiplied by these. They nudge near-ties, never override scarcity. */
  orderingWeight: { high: 1.3, medium: 1.15, low: 1, unlisted: 1 },
  nonSplittableOrderingMultiplier: 1.25,

  scoring: {
    /** Cross-strategy composite of normalized metrics. Must sum to 1. */
    compositeWeights: { early: 0.35, fragmentation: 0.25, balance: 0.25, breathingRoom: 0.15 },
    /** Reorganize adds the change metric (least changes) and takes its weight proportionally from the others. Sums to 1. */
    compositeWeightsReorganize: { early: 0.28, fragmentation: 0.2, balance: 0.2, breathingRoom: 0.12, change: 0.2 },
    /** M_frag = extra sessions + this x distinct days used. */
    fragmentationDayWeight: 0.1,
    /** Busy items are padded by this much when the breathing-room strategy builds a candidate. */
    bufferMinutes: 15,
    /** Soft daily cap on task minutes; load above it is penalized, never forbidden. */
    softDailyCapMinutes: 360,
    /** M_breath = touching blocks + this x overload hours. */
    overloadWeight: 2,
    /** Reorganize: displacement hours are divided by this (one week) in the change metric. */
    displacementHoursDivisor: 168,
  },

  /** Feasibility analysis. */
  analysis: {
    /** Heuristic only: a task whose usable time is under this multiple of its need is called tightly constrained. */
    tightSupplyRatio: 1.5,
  },

  /**
   * Two candidates are different alternatives only if their distance is at least max(minMinutes, fraction x the larger
   * schedule's placed minutes). Distance is the minutes of scheduled time that differ, plus `sessionCountMinutes` for
   * every session more or fewer a task has, so continuous and split arrangements stay distinct (ADR-073).
   */
  diversity: { minMinutes: 60, fraction: 0.1, sessionCountMinutes: 30 },
})

export const GRID_MS = SCHEDULING.gridMinutes * 60_000
