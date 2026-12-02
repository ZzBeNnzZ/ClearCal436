import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMatches } from 'react-router'
import { setViewOptionsExpanded } from '../../core/services/preferences'
import { useMediaQuery } from '../../shared/a11y/useMediaQuery'
import { Dialog } from '../../shared/ui/Dialog'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useAppSnapshot, useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'
import { selectViewOptionsExpanded } from '../../state/selectors'
import { usePreview } from '../event-preview'
import { VIEW_OPTIONS_RAIL_QUERY } from './layout'
import { ViewOptionsContent } from './ViewOptionsContent'
import { ViewOptionsContext, type ViewOptionsApi } from './viewOptionsContext'

function routeHasViewOptions(handle: unknown): boolean {
  return typeof handle === 'object' && handle !== null && 'viewOptions' in handle && handle.viewOptions === true
}

/**
 * Owns the View options state. The expanded/collapsed choice is a persisted display preference; whether event
 * details currently cover the rail is session state, so opening details never overwrites the preference.
 */
export function ViewOptionsProvider({ children }: { children: ReactNode }) {
  const snapshot = useAppSnapshot()
  const { run } = useCommands()
  const announce = useAnnounce()
  const preview = usePreview()
  const available = useMatches().some((match) => routeHasViewOptions(match.handle))
  const railWide = useMediaQuery(VIEW_OPTIONS_RAIL_QUERY)
  const [dialogOpen, setDialogOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const focusRequest = useRef(false)

  const expanded = selectViewOptionsExpanded(snapshot)
  const detailsOpen = preview.current !== null
  const visible = available && railWide && expanded && !detailsOpen

  const persist = useCallback(
    async (next: boolean) => {
      // Display-only: saved, but never becomes the Undo target (FR-022).
      const result = await run(setViewOptionsExpanded(next), { undoable: false })
      if (!result.ok) announce(describeFailure(result.error), 'assertive')
      return result.ok
    },
    [run, announce],
  )

  const toggle = useCallback(() => {
    if (!railWide) {
      setDialogOpen(true)
      return
    }
    if (detailsOpen) {
      // Bring the rail back in place of the details; the details close without changing any preference.
      focusRequest.current = true
      preview.close()
      if (!expanded) void persist(true)
      return
    }
    if (!expanded) focusRequest.current = true
    void persist(!expanded)
  }, [railWide, detailsOpen, expanded, preview, persist])

  const collapse = useCallback(() => {
    void persist(false).then((saved) => {
      if (saved) toggleRef.current?.focus()
    })
  }, [persist])

  const consumeFocusRequest = useCallback(() => {
    const requested = focusRequest.current
    focusRequest.current = false
    return requested
  }, [])

  const api = useMemo<ViewOptionsApi>(
    () => ({ available, railWide, visible, toggle, collapse, consumeFocusRequest, toggleRef }),
    [available, railWide, visible, toggle, collapse, consumeFocusRequest],
  )

  return (
    <ViewOptionsContext.Provider value={api}>
      {children}
      {available && !railWide && (
        <Dialog
          open={dialogOpen}
          title="View options"
          onClose={() => {
            setDialogOpen(false)
          }}
        >
          <ViewOptionsContent />
        </Dialog>
      )}
    </ViewOptionsContext.Provider>
  )
}
