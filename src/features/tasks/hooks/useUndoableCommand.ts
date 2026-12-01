import type { SnapshotCommand } from '../../../core/services/command'
import { focusFallback } from '../../../shared/a11y/focus'
import { useAnnounce } from '../../../shared/ui/useAnnounce'
import { useToast } from '../../../shared/ui/useToast'
import { useCommands } from '../../../state/hooks'
import { describeFailure } from '../../../state/messages'

export function useUndoableCommand() {
  const { run, undo } = useCommands()
  const announce = useAnnounce()
  const toast = useToast()

  return async (command: SnapshotCommand, message: string) => {
    const result = await run(command)
    if (!result.ok) {
      announce(describeFailure(result.error), 'assertive')
      return false
    }
    toast({
      message, actionLabel: 'Undo',
      onAction: () => {
        void undo(result.value.revision).then((outcome) => {
          announce(outcome.ok ? 'Change undone' : describeFailure(outcome.error), outcome.ok ? 'polite' : 'assertive')
          if (document.activeElement === document.body) focusFallback()
        })
      },
    })
    // A filtered row may disappear after completion or deletion.
    window.setTimeout(() => {
      if (document.activeElement === document.body) focusFallback()
    }, 0)
    return true
  }
}
