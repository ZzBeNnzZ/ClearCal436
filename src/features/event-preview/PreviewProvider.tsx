import { useCallback, useMemo, useState, type ReactNode } from 'react'
import type { AgendaItem, BlockAgendaItem } from '../../core/agenda/agenda'
import { Dialog } from '../../shared/ui/Dialog'
import { BlockDialog, FindTimesDialog } from '../scheduling'
import { EventPreviewBody } from './EventPreview'
import { PreviewContext, type MoveMode, type PreviewApi } from './previewContext'

/**
 * Holds the selected item and shows its details in a centered modal dialog at every width (ADR-044), so opening
 * details never changes the page layout. Dialog handles focus in, Escape, and focus return to the card.
 */
export function PreviewProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<AgendaItem | null>(null)
  const [moving, setMoving] = useState<{ item: BlockAgendaItem; mode: MoveMode } | null>(null)
  const moveBlock = useCallback((item: BlockAgendaItem, mode: MoveMode = 'manual') => {
    setMoving({ item, mode })
  }, [])

  const close = useCallback(() => {
    setCurrent(null)
  }, [])

  const api = useMemo<PreviewApi>(
    () => ({
      current,
      // The opener gets focus back from Dialog, which records the focused element when it opens.
      open: (item) => {
        setCurrent(item)
      },
      close,
      moveBlock,
    }),
    [current, close, moveBlock],
  )

  return (
    <PreviewContext.Provider value={api}>
      {children}
      {current && (
        <Dialog open title={current.title} onClose={close}>
          <EventPreviewBody item={current} onDone={close} onMoveBlock={moveBlock} />
        </Dialog>
      )}
      {moving?.mode === 'manual' && (
        <BlockDialog
          taskId={moving.item.taskId}
          blockId={moving.item.blockId}
          onClose={() => {
            setMoving(null)
          }}
        />
      )}
      {moving?.mode === 'find' && (
        <FindTimesDialog
          taskId={moving.item.taskId}
          blockId={moving.item.blockId}
          onClose={() => {
            setMoving(null)
          }}
        />
      )}
    </PreviewContext.Provider>
  )
}
