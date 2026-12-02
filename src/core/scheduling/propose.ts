import type { AppSnapshot } from '../model/types'
import { err, ok, type Result } from '../services/result'
import { dedupeCanonical } from './canonical'
import { buildContext } from './context'
import { generateCandidates } from './generate'
import { selectProposals, type SelectionOptions } from './rank'
import { analyzeFeasibility } from './relax'
import type { ContextError, FeasibilityAnalysis, GeneratedCandidate, GenerationOptions, GenerationResult, ProposalResult, ScheduleRequest, SchedulingContext } from './types'
import { validateCandidate } from './validate'

/** What the independent validator needs to judge a candidate: the same snapshot, clock and request the context was built from. */
export interface ValidationContext {
  snapshot: AppSnapshot
  now: Date
  request: ScheduleRequest
  maxOccurrences?: number
}

export interface ProposalOptions extends GenerationOptions, SelectionOptions {
  /** When given, every candidate is independently validated before scoring and selection. */
  validation?: ValidationContext
}

/**
 * Candidate pool to final alternatives: canonical deduplication, independent validation (when a snapshot is given),
 * scoring, ranking and diversity selection. Pure, deterministic and free of browser APIs.
 *
 * Validation runs before scoring, so an invalid candidate can never take a place from a valid one. Only validated
 * candidates are marked `validated: true`, and only a validated complete candidate makes the status `feasible-found`.
 * Everything else is `infeasible-proven` (the analysis proved it) or `unknown`: a search that ends, even by exhausting
 * its bounds, proves nothing.
 */
export function proposeFromGeneration(ctx: SchedulingContext, generation: GenerationResult, options: SelectionOptions & { validation?: ValidationContext } = {}): ProposalResult {
  const { unique, removed } = dedupeCanonical(ctx, generation.candidates)
  const v = options.validation
  const accept = (c: GeneratedCandidate): boolean => {
    if (v && !validateCandidate(v.snapshot, v.now, v.request, c, v.maxOccurrences === undefined ? {} : { maxOccurrences: v.maxOccurrences }).valid) return false
    return options.accept ? options.accept(c) : true
  }
  const selection = selectProposals(ctx, unique, generation.outstandingNotCovered.length, { accept })
  const candidates = v ? selection.selected.map((s) => ({ ...s, candidate: { ...s.candidate, validated: true } })) : selection.selected
  const feasibleFound = v !== undefined && selection.tier === 'complete' && candidates.length > 0
  const infeasibleProven = generation.analysis.status === 'infeasible-proven'
  const kind = candidates.length > 0 ? 'candidates' : generation.kind === 'candidates' ? 'none-found' : generation.kind
  return {
    generation,
    status: feasibleFound ? 'feasible-found' : infeasibleProven ? 'infeasible-proven' : 'unknown',
    validated: v !== undefined,
    candidates,
    tier: selection.tier,
    kind,
    pipeline: {
      generated: generation.candidates.length,
      exactDuplicatesRemoved: removed,
      rejected: selection.rejected,
      tierSize: selection.tierSize,
      notSelected: selection.notSelected,
      partialsOmitted: selection.partialsOmitted,
    },
  }
}

export function proposeSchedules(ctx: SchedulingContext, analysis: FeasibilityAnalysis, options: ProposalOptions = {}, snapshot?: AppSnapshot): ProposalResult {
  const { validation, accept } = options
  return proposeFromGeneration(ctx, generateCandidates(ctx, analysis, options, snapshot), { ...(validation ? { validation } : {}), ...(accept ? { accept } : {}) })
}

export function proposeSchedulesFor(s: AppSnapshot, now: Date, request: ScheduleRequest, options: ProposalOptions = {}): Result<ProposalResult, ContextError> {
  const built = buildContext(s, now, request, options.maxOccurrences === undefined ? {} : { maxOccurrences: options.maxOccurrences })
  if (!built.ok) return err(built.error)
  const validation: ValidationContext = options.validation ?? { snapshot: s, now, request, ...(options.maxOccurrences === undefined ? {} : { maxOccurrences: options.maxOccurrences }) }
  return ok(proposeSchedules(built.value, analyzeFeasibility(built.value), { ...options, validation }, s))
}
