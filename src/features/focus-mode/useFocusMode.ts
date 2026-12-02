import { useNavigate } from 'react-router'
import { enterFocus, exitFocus } from '../../core/services/preferences'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'

/** Enter or leave Focus Mode; both are reversible and never change events or tasks (FR-021). */
export function useFocusMode() {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const navigate = useNavigate()

  return {
    active: snapshot.preferences.focusMode,
    enter: async () => {
      const result = await run(enterFocus())
      if (!result.ok) {
        announce(describeFailure(result.error), 'assertive')
        return
      }
      announce('Focus Mode on')
      void navigate('/focus')
    },
    exit: async () => {
      const result = await run(exitFocus())
      if (!result.ok) {
        announce(describeFailure(result.error), 'assertive')
        return
      }
      announce('Focus Mode off. Your previous view is back.')
      void navigate('/today')
    },
  }
}
