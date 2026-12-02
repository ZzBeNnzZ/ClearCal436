import type { SnapshotCommand } from '../../core/services/command'
import { focusFallback } from '../../shared/a11y/focus'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useToast } from '../../shared/ui/useToast'
import { useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'

/** Run a scheduling command and offer Undo (FR-022). Returns the result so callers can recover from conflicts. */
export function useConfirmWithUndo() {
  const { run, undo } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()

  return async (command: SnapshotCommand, message: string) => {
    const result = await run(command)
    if (!result.ok) return result
    toast({
      message,
      actionLabel: 'Undo',
      onAction: () => {
        void undo(result.value.revision).then((outcome) => {
          announce(outcome.ok ? 'Change undone' : describeFailure(outcome.error), outcome.ok ? 'polite' : 'assertive')
          if (document.activeElement === document.body) focusFallback()
        })
      },
    })
    return result
  }
}
