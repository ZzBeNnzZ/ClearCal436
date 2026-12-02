import type { ValidationIssue } from '../model/schemas'
import { newId as defaultNewId } from '../model/ids'
import type { AppSnapshot, Id, ISOInstant, TaskBlock } from '../model/types'
import { alignUp } from '../scheduling/grid'
import { schedulingFingerprint } from '../scheduling/fingerprint'
import type { GeneratedCandidate, ScheduleRequest } from '../scheduling/types'
import { validateCandidate } from '../scheduling/validate'
import type { SnapshotCommand } from './command'
import { err, ok, type Result } from './result'

/**
 * A chosen candidate, frozen for confirmation (SPEC §4.3). It is plain data: creating one writes nothing. The block ids
 * are assigned once here, so applying the same plan twice is recognised instead of adding the blocks again.
 */
export interface ConfirmablePlan {
  version: 1
  /** `schedulingFingerprint` of the snapshot the plan was made for. */
  fingerprint: string
  request: ScheduleRequest
  candidate: GeneratedCandidate
  /** One id per proposed block, in the order of `candidate.allocations[].newBlocks`. */
  blockIds: Id[]
  createdAt: ISOInstant
}

const issue = (path: string, message: string): ValidationIssue[] => [{ path, message }]

/** The blocks a candidate proposes, with the plan's ids. Null when the ids do not match the candidate. */
function proposedBlocks(plan: ConfirmablePlan): TaskBlock[] | null {
  const proposed = plan.candidate.allocations.flatMap((a) => a.newBlocks.map((b) => ({ taskId: a.taskId, start: b.start, end: b.end })))
  if (proposed.length !== plan.blockIds.length || new Set(plan.blockIds).size !== plan.blockIds.length) return null
  return proposed.map((b, i) => ({ id: plan.blockIds[i] as Id, ...b }))
}

/**
 * Turn a chosen candidate into a plan. The candidate is validated against the snapshot and clock first, so a plan can only
 * be created for something that is valid right now. Pure: nothing is stored or changed.
 */
export function createPlan(s: AppSnapshot, now: Date, request: ScheduleRequest, candidate: GeneratedCandidate, options: { newId?: () => Id } = {}): Result<ConfirmablePlan, ValidationIssue[]> {
  const report = validateCandidate(s, now, request, candidate)
  if (!report.valid) return err(report.violations.map((v) => ({ path: 'plan.invalid', message: v.message })))
  const count = candidate.allocations.reduce((t, a) => t + a.newBlocks.length, 0)
  if (count === 0) return err(issue('plan.empty', 'This plan would not change the schedule'))
  const make = options.newId ?? defaultNewId
  return ok({
    version: 1,
    fingerprint: schedulingFingerprint(s),
    request,
    candidate,
    blockIds: Array.from({ length: count }, () => make()),
    createdAt: now.toISOString(),
  })
}

/**
 * Apply a plan as one command, so the store records one revision and one Undo for the whole operation. Nothing is
 * written unless every check passes against the CURRENT snapshot and clock:
 *  1. the plan has not been applied before (its block ids are absent);
 *  2. the scheduling fingerprint is unchanged (events, exceptions, tasks, blocks, windows, zone);
 *  3. the independent validator accepts the candidate again with the current clock, so a block that has started, a new
 *     conflict or a changed need is caught even if the fingerprint check were somehow bypassed.
 * Keep mode adds the new blocks. Reorganize also removes the movable blocks the plan replaces and keeps retained ones.
 */
export function confirmPlan(plan: ConfirmablePlan, clock: { now: Date }): SnapshotCommand {
  return (s) => {
    const blocks = proposedBlocks(plan)
    if (!blocks) return err(issue('plan.invalid', 'This plan is damaged. Generate schedules again.'))
    if (blocks.some((b) => s.taskBlocks.some((x) => x.id === b.id))) return err(issue('plan.duplicate', 'This plan was already applied.'))
    if (schedulingFingerprint(s) !== plan.fingerprint) return err(issue('plan.stale', 'Your calendar changed after this plan was made. Generate schedules again.'))
    const report = validateCandidate(s, clock.now, plan.request, plan.candidate)
    if (!report.valid) return err(report.violations.map((v) => ({ path: 'plan.invalid', message: v.message })))

    const nowRounded = alignUp(clock.now.getTime())
    const replaced = new Set<Id>()
    if (plan.request.mode === 'reorganize') {
      for (const a of plan.candidate.allocations) {
        const keep = new Set([...a.retainedBlockIds, ...a.pinnedBlockIds])
        for (const b of s.taskBlocks) if (b.taskId === a.taskId && Date.parse(b.start) >= nowRounded && !keep.has(b.id)) replaced.add(b.id)
      }
    }
    return ok({ ...s, taskBlocks: [...s.taskBlocks.filter((b) => !replaced.has(b.id)), ...blocks] })
  }
}
