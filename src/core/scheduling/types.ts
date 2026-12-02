import type { FlexibleTask, Id, ISOInstant, Priority, TaskBlock } from '../model/types'
import type { Interval } from '../time/intervals'

export type ScheduleMode = 'keep' | 'reorganize'

export interface ScheduleRequest {
  mode: ScheduleMode
  /** Restrict scheduling to these tasks. Everything else keeps its blocks as busy time. */
  taskIds?: readonly Id[]
}

/** Test hook for the recurrence occurrence limit. */
export interface ContextOptions {
  maxOccurrences?: number
}

export type ExcludedReason = 'completed' | 'deadline-passed' | 'nothing-remaining' | 'not-selected'

export interface ExcludedTask {
  taskId: Id
  reason: ExcludedReason
}

export type ConfigIssue = 'min-exceeds-max' | 'max-below-need'

/** One task the engine will try to schedule, with everything the search needs precomputed. */
export interface EligibleTask {
  task: FlexibleTask
  /** Minutes still to place: duration minus preserved (previously allocated) minutes. Never derived from candidate choices. */
  needMinutes: number
  /** Minutes of blocks that stay as they are (all blocks in Keep mode; past and ongoing blocks in Reorganize). */
  preservedMinutes: number
  /** Future blocks that Reorganize may move (empty in Keep mode). */
  movableBlocks: TaskBlock[]
  movableMinutes: number
  /** Minutes the candidate must schedule: `needMinutes`, or the larger movable total so allocated time is never lost. */
  targetMinutes: number
  /** Everything allocated before this run: preserved plus movable minutes. */
  minutesBefore: number
  /** Effective session bounds. Minimum defaults to 30; no maximum unless the task sets one. */
  minSession: number
  maxSession?: number
  configIssue?: ConfigIssue
  /** `[max(now, earliest start), min(deadline, horizon end))`, or null if empty. */
  window: Interval | null
  /** Exact free time of this task (windows within the window, minus busy time). Used for sound capacity bounds. */
  usable: Interval[]
  /** `usable` with each start moved to its first grid point; runs with no grid start are dropped. */
  startable: Interval[]
  /** The deadline lies beyond the horizon, so usable time was clipped. */
  beyondHorizon: boolean
}

export interface SchedulingContext {
  mode: ScheduleMode
  timeZone: string
  now: number
  nowRounded: number
  horizon: { start: number; end: number; capped: boolean }
  /** Eligible tasks in stable id order. */
  tasks: EligibleTask[]
  excluded: ExcludedTask[]
  /** Requested task ids that do not exist. */
  unknownTaskIds: Id[]
  /** Merged busy intervals inside the horizon: fixed busy events (hidden calendars included), preserved blocks of every task. */
  busy: Interval[]
  preservedBlocks: TaskBlock[]
  movableBlocks: TaskBlock[]
}

export type ContextError =
  | { code: 'incomplete-busy-time'; eventIds: Id[] }
  | { code: 'too-many-tasks'; count: number; max: number }

// ---- Feasibility analysis (Increment 3, step 2) ----

/** The three outcomes the engine may ever report. The relaxation itself can only produce the last two. */
export type FeasibilityStatus = 'feasible-found' | 'infeasible-proven' | 'unknown'

/**
 * `proven`: a necessary condition of the real problem is violated, so no valid schedule exists for what is described.
 * `heuristic`: an explanation or warning that proves nothing.
 * `not-analyzed`: something the analysis could not examine (for example time beyond the horizon).
 */
export type Certainty = 'proven' | 'heuristic' | 'not-analyzed'

export type DiagnosticCode =
  | 'deadline-passed'
  | 'no-usable-time'
  | 'insufficient-total-time'
  | 'insufficient-uninterrupted-time'
  | 'sessions-too-short'
  | 'incompatible-session-constraints'
  | 'competing-tasks'
  | 'beyond-horizon'
  | 'tight-supply'

export interface FeasibilityDiagnostic {
  code: DiagnosticCode
  certainty: Certainty
  taskIds: Id[]
  details?: Record<string, number | string>
}

export interface TaskFeasibility {
  taskId: Id
  /** Minutes this run must place for the task (see `EligibleTask.targetMinutes`). */
  targetMinutes: number
  /** Minutes allocated before this run. In Reorganize some of these may move. */
  previouslyAllocatedMinutes: number
  /** Exact free minutes of the task inside its range, without rounding. */
  usableMinutes: number
  /** Sound upper bound on the minutes this task could receive in any valid schedule, even partial. */
  maxPossibleMinutes: number
  /** The deadline lies beyond the horizon, so time-based conclusions are not drawn. */
  horizonLimited: boolean
  /** Needs exactly one session (cannot split, or the whole need is below the minimum session). */
  singleSession: boolean
  /** `infeasible-proven` only when this task alone violates a necessary condition. */
  status: Exclude<FeasibilityStatus, 'feasible-found'>
}

export interface CriticalSet {
  taskIds: Id[]
  demandMinutes: number
  capacityMinutes: number
  deficitMinutes: number
}

export interface FeasibilityAnalysis {
  /** `infeasible-proven` if a modelled task or the competing set violates a necessary condition. Never `feasible-found`. */
  status: Exclude<FeasibilityStatus, 'feasible-found'>
  /** What proved it: `task` (a task alone) and/or `batch` (tasks competing for shared time). */
  provenBy: ('task' | 'batch')[]
  nothingToSchedule: boolean
  mode: ScheduleMode
  tasks: TaskFeasibility[]
  excluded: ExcludedTask[]
  diagnostics: FeasibilityDiagnostic[]
  batch: {
    /** Tasks inside the relaxation (everything not limited by the horizon). */
    modelledTaskIds: Id[]
    outsideHorizonTaskIds: Id[]
    individuallyProvenTaskIds: Id[]
    demandMinutes: number
    /** The tasks that are not individually impossible, analysed together. */
    amongFeasible: {
      taskIds: Id[]
      demandMinutes: number
      /** Upper bound on the minutes all of them could receive together. */
      relaxedMaxMinutes: number
      deficitMinutes: number
      /** The competing set behind a proven deficit, or null. Not "the tasks that lose". */
      critical: CriticalSet | null
    }
    /** Sound upper bound on total scheduled minutes in any valid (possibly partial) schedule of the modelled tasks. */
    coverageUpperBoundMinutes: number
    /** `demandMinutes - coverageUpperBoundMinutes`: minutes no valid schedule can place. */
    unavoidableShortfallMinutes: number
  }
  stats: { elementaryIntervals: number; edges: number; flowRuns: number }
}

// ---- Candidate generation (Increment 3, step 3) ----

export type StrategyId = 'early' | 'balanced' | 'compact' | 'breathing' | 'least-changes'
export type OrderingId = 'tightest-first' | 'deadline-first'

/** Test and tuning hooks. Defaults come from `SCHEDULING`. */
export interface GenerationOptions {
  strategies?: readonly StrategyId[]
  orderings?: readonly OrderingId[]
  limits?: Partial<{ maxDiscrepancy: number; nodesPerRun: number; nodesGlobal: number; branch: number; leavesPerRun: number }>
  maxOccurrences?: number
}

export interface ProposedBlock {
  start: ISOInstant
  end: ISOInstant
}

/** One task's part of a candidate. Preserved blocks (past, ongoing, completed tasks) are never listed here. */
export interface TaskAllocation {
  taskId: Id
  /** `complete`: everything this run had to place is placed. `partial`: some. `none`: nothing. */
  status: 'complete' | 'partial' | 'none'
  /** Newly proposed sessions (in Reorganize these replace the task's movable blocks). */
  newBlocks: ProposedBlock[]
  /** Existing movable blocks that stay exactly as they are (Reorganize only). */
  retainedBlockIds: Id[]
  /** Existing blocks that are not valid placements, kept as they are and flagged (Reorganize only). */
  pinnedBlockIds: Id[]
  /** What this run had to place for the task: its need after preserved and pinned minutes (never below movable minutes). */
  targetMinutes: number
  /** New plus retained minutes. */
  placedMinutes: number
  unscheduledMinutes: number
  /** A pinned legacy block conflicts with a rule. Never a new conflict. */
  legacyConflict: boolean
  /** The breathing-room buffer had to be dropped for this task. */
  bufferRelaxed: boolean
}

/**
 * A raw candidate from the bounded search. Deliberately unscored and unranked (Step 4 scores, ranks and selects), and
 * not yet independently validated (Step 5), so it never claims feasibility by itself.
 */
export interface GeneratedCandidate {
  id: string
  /** Canonical description of the proposed and retained blocks, for deduplication. */
  signature: string
  strategy: StrategyId
  ordering: OrderingId
  mode: ScheduleMode
  /** Every eligible task is fully placed. This says nothing about outstanding tasks outside the eligible set. */
  complete: boolean
  /** True only after the independent validator accepted this exact candidate against the current snapshot and clock. */
  validated: boolean
  allocations: TaskAllocation[]
  unscheduledTaskIds: Id[]
  /** The order in which the search decided the tasks. */
  decisionOrder: Id[]
  /** No expired or unselected task is outstanding, so the candidate covers everything still to do. */
  coversAllOutstanding: boolean
}

export interface RunStats {
  strategy: StrategyId
  ordering: OrderingId
  nodes: number
  /** The highest discrepancy level that was explored completely, or -1. */
  levelsCompleted: number
  limitReached: boolean
  complete: number
  partial: number
}

export interface GenerationResult {
  mode: ScheduleMode
  kind: 'candidates' | 'none-found' | 'nothing-to-schedule' | 'no-valid-reorganization'
  candidates: GeneratedCandidate[]
  analysis: FeasibilityAnalysis
  excluded: ExcludedTask[]
  /** Expired or unselected tasks that still have work: a schedule of the eligible tasks does not cover them. */
  outstandingNotCovered: ExcludedTask[]
  pinned: { taskId: Id; blockId: Id; reason: string }[]
  /** Reorganize found nothing better than leaving every existing block where it is. */
  baselineRetained: boolean
  beyondHorizonTaskIds: Id[]
  horizon: { end: number; capped: boolean }
  /** Neither claim is made by the search: `infeasibleProven` comes from the analysis only. */
  claims: { feasibleFound: false; infeasibleProven: boolean }
  search: {
    nodes: number
    limitReached: boolean
    globalLimitReached: boolean
    /** Every run finished all its levels without hitting a limit. Still a bounded search, not an exhaustive one. */
    exhaustedWithinBounds: boolean
    runs: RunStats[]
    candidatesComplete: number
    candidatesPartial: number
    duplicatesDropped: number
    conservationRejected: number
    leavesTruncated: number
  }
}

// ---- Scoring, ranking and selection (Increment 3, step 4) ----

/** The objectives a candidate can be best at. Scores bias ranking only; they never decide validity. */
export type ObjectiveId = 'finish-early' | 'balanced-workload' | 'fewer-interruptions' | 'more-breathing-room' | 'least-changes'

/** Why a candidate was selected. */
export type SelectionReason = 'best-overall' | 'most-coverage' | 'priority-coverage' | ObjectiveId | 'next-best'

export interface DayLoad {
  /** Local calendar date. */
  date: string
  minutes: number
}

export interface TaskCompletion {
  taskId: Id
  /** End of the task's last proposed or retained session, or null when nothing is placed. */
  completesAt: ISOInstant | null
  deadline: ISOInstant
  /** Minutes between the last session's end and the deadline, or null when nothing is placed. */
  marginMinutes: number | null
  status: TaskAllocation['status']
}

/** Raw metric values of the approved formulas (lower is better for all of them). */
export interface RawScores {
  /** Mean over scheduled tasks of (end - now) / (deadline - now), clamped to [0, 1]. */
  early: number
  /** Extra sessions (sessions beyond one per scheduled task) + 0.1 x distinct days used. */
  fragmentation: number
  /** Population standard deviation of daily task minutes over the days that offer usable time. */
  balance: number
  /** Blocks closer than the buffer to other blocks or busy time + 2 x hours above the soft daily cap. */
  breathing: number
  /** Existing blocks not kept + displacement hours / 168. Null in Keep mode. */
  change: number | null
}

export interface CandidateMetrics {
  scheduledMinutes: number
  unscheduledMinutes: number
  eligibleTasks: number
  fullyAccommodatedTasks: number
  unscheduledByPriority: Record<Priority, number>
  /** Unscheduled minutes weighted by priority (high 4, medium 3, low 2, unlisted 1). */
  weightedUnscheduledMinutes: number
  /** New sessions proposed (retained blocks excluded). */
  proposedSessions: number
  /** Proposed plus retained sessions. */
  totalSessions: number
  workingDaysUsed: number
  dailyLoad: DayLoad[]
  completion: TaskCompletion[]
  /** Previously allocated minutes that stay as they are: past and ongoing blocks, retained blocks and flagged blocks. */
  preservedMinutes: number
  /** Existing movable blocks: kept as they are, moved (replaced one to one), replaced (merged into fewer sessions), flagged (conflicting, kept). */
  existingBlocks: { kept: number; moved: number; replaced: number; flagged: number }
  displacementHours: number
  /** Expired or unselected tasks that still have work. */
  outstandingExcludedTasks: number
  /** Every eligible task is fully placed and no outstanding task was left out. Never true otherwise. */
  accommodatesAllOutstanding: boolean
  raw: RawScores
}

/** Raw values scaled to [0, 1] across the candidates being compared (min-max). Equal values all become 0. */
export interface ScoreComponents {
  early: number
  fragmentation: number
  balance: number
  breathing: number
  change: number | null
}

export interface ScoredCandidate {
  candidate: GeneratedCandidate
  /** Canonical comparison form: final sessions per task, independent of block order, ids and search path. */
  signature: string
  metrics: CandidateMetrics
  components: ScoreComponents
  /** Weighted sum of the components (lower is better). Secondary to completeness and, for partial candidates, to coverage. */
  composite: number
  tier: 'complete' | 'partial'
}

export interface SelectedCandidate extends ScoredCandidate {
  /** 1-based position in the final order. */
  rank: number
  objective: SelectionReason
  /** Objectives this candidate (or a skipped near-identical one) is best at within its tier. */
  represents: ObjectiveId[]
  /** Smallest diversity distance to another selected candidate, or null when it is the only one. */
  nearestDistance: number | null
}

export interface ProposalResult {
  generation: GenerationResult
  /**
   * `feasible-found` only when a validated complete candidate is returned. `infeasible-proven` only when the analysis
   * proved it. Otherwise `unknown`: a search that ends (even by exhausting its bounds) proves nothing.
   */
  status: 'feasible-found' | 'infeasible-proven' | 'unknown'
  /** Whether the returned candidates went through the independent validator. */
  validated: boolean
  /** At most five, best first. Fewer when fewer meaningfully different alternatives exist. Never padded. */
  candidates: SelectedCandidate[]
  /** `complete` when any candidate is complete (partial ones are then omitted), `partial` otherwise, `none` when nothing is proposed. */
  tier: 'complete' | 'partial' | 'none'
  kind: GenerationResult['kind']
  pipeline: {
    generated: number
    exactDuplicatesRemoved: number
    /** Dropped by the acceptance check (the independent validator in a later step). Zero until it is wired in. */
    rejected: number
    tierSize: number
    /** Tier candidates not returned, mostly because they were near-identical to a returned one. */
    notSelected: number
    partialsOmitted: number
  }
}

// ---- Independent validation (Increment 3, step 5) ----

export type ViolationCode =
  | 'mode-mismatch'
  | 'unknown-task'
  | 'ineligible-task'
  | 'duplicate-allocation'
  | 'invalid-reference'
  | 'retention-not-allowed'
  | 'off-grid'
  | 'bad-duration'
  | 'in-past'
  | 'before-earliest'
  | 'after-deadline'
  | 'beyond-horizon'
  | 'outside-window'
  | 'overlaps-busy'
  | 'overlaps-new'
  | 'touching-sessions'
  | 'split-not-allowed'
  | 'session-too-short'
  | 'session-too-long'
  | 'over-allocated'
  | 'allocation-reduced'
  | 'claim-mismatch'
  | 'incomplete-busy-time'

export interface Violation {
  code: ViolationCode
  taskId?: Id
  blockId?: Id
  message: string
}

export interface ValidationReport {
  valid: boolean
  violations: Violation[]
}
