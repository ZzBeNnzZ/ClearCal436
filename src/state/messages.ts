import type { CommandFailure } from './context'

/** Plain-language text for a failed command, suitable for an assertive announcement. */
export function describeFailure(failure: CommandFailure): string {
  if (Array.isArray(failure)) return 'That change is not valid, so it was not saved.'
  return failure.message
}
