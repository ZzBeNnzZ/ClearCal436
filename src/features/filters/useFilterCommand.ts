import { describeActiveFilters } from '../../core/agenda/displayFilters'
import type { SnapshotCommand } from '../../core/services/command'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'

/** Run a filter change and say what is now shown, so filtering is never silent (FR-015, A11Y-006). */
export function useFilterCommand(opts: { weeks?: boolean } = {}) {
  const { run } = useCommands()
  const announce = useAnnounce()
  return async (command: SnapshotCommand) => {
    const result = await run(command)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return
    }
    announce(describeActiveFilters(result.value, opts) ?? 'Showing everything')
  }
}
