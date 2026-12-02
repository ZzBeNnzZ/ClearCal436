import type { AppSnapshot } from '../../core/model/types'
import { proposeSchedulesFor } from '../../core/scheduling/propose'
import type { ProposalResult, ScheduleRequest } from '../../core/scheduling/types'

/** What the page sends to the scheduler. Plain data only, so it can cross a worker boundary unchanged. */
export interface SchedulerInput {
  snapshot: AppSnapshot
  /** The clock in epoch milliseconds. */
  now: number
  request: ScheduleRequest
}

export type SchedulerOutput = { ok: true; proposal: ProposalResult } | { ok: false; message: string; cancelled?: boolean }

/**
 * Run the engine for one request. Pure and free of browser APIs: the worker calls it, and tests call it directly.
 * The raw candidate pool is dropped from the reply (only the selected, validated candidates are needed) so very little
 * has to be copied back to the page.
 */
export function handleSchedulerRequest(input: SchedulerInput): SchedulerOutput {
  try {
    const result = proposeSchedulesFor(input.snapshot, new Date(input.now), input.request)
    if (!result.ok) {
      const e = result.error
      return {
        ok: false,
        message:
          e.code === 'too-many-tasks'
            ? `ClearCal can schedule up to ${String(e.max)} tasks at once and you have ${String(e.count)}. Complete or delete some tasks and try again.`
            : 'Some repeating events could not be fully checked, so ClearCal cannot schedule safely. Shorten or end the repeating series and try again.',
      }
    }
    const proposal = result.value
    return { ok: true, proposal: { ...proposal, generation: { ...proposal.generation, candidates: [] } } }
  } catch {
    return { ok: false, message: 'Something went wrong while generating schedules. Your calendar is unchanged.' }
  }
}
