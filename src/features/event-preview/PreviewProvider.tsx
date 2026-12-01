import { X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AgendaItem, BlockAgendaItem } from '../../core/agenda/agenda'
import { focusFallback } from '../../shared/a11y/focus'
import { useMediaQuery } from '../../shared/a11y/useMediaQuery'
import { Dialog } from '../../shared/ui/Dialog'
import { BlockDialog } from '../scheduling'
import { EventPreviewBody } from './EventPreview'
import { PreviewContext, type PreviewApi } from './previewContext'
import { usePreview } from './usePreview'

export const WIDE_QUERY = '(min-width: 1024px)'

/** Holds the selected item. On wide screens the details render in <PreviewPanel> (an aside); otherwise in a dialog. */
export function PreviewProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<AgendaItem | null>(null)
  const [moving, setMoving] = useState<BlockAgendaItem | null>(null)
  const opener = useRef<HTMLElement | null>(null)
  const wide = useMediaQuery(WIDE_QUERY)

  const close = useCallback(() => {
    setCurrent(null)
    const target = opener.current
    opener.current = null
    // Dialog restores focus itself; the aside needs it done here.
    if (wide) {
      if (target?.isConnected) target.focus()
      else focusFallback()
    }
  }, [wide])

  const api = useMemo<PreviewApi>(
    () => ({
      current,
      open: (item, el) => {
        opener.current = el
        setCurrent(item)
      },
      close,
      moveBlock: setMoving,
    }),
    [current, close],
  )

  return (
    <PreviewContext.Provider value={api}>
      {children}
      {!wide && current && (
        <Dialog open title={current.title} onClose={close}>
          <EventPreviewBody item={current} onDone={close} onMoveBlock={setMoving} />
        </Dialog>
      )}
      {moving && (
        <BlockDialog
          taskId={moving.taskId}
          blockId={moving.blockId}
          onClose={() => {
            setMoving(null)
          }}
        />
      )}
    </PreviewContext.Provider>
  )
}

/** Right-hand detail panel for wide layouts (SPEC §2.2). Renders nothing when closed or on narrow screens. */
export function PreviewPanel() {
  const { current, close, moveBlock } = usePreview()
  const wide = useMediaQuery(WIDE_QUERY)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!current) return
    headingRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && panelRef.current?.contains(document.activeElement)) close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [current, close])

  if (!wide || !current) return null
  return (
    <aside ref={panelRef} aria-label="Event details" className="relative rounded-xl border border-line bg-card p-5 lg:w-80 lg:shrink-0 lg:self-start">
      <h2 ref={headingRef} tabIndex={-1} className="mb-4 pr-12 text-xl font-semibold">
        {current.title}
      </h2>
      <EventPreviewBody item={current} onDone={close} onMoveBlock={moveBlock} />
      <button
        type="button"
        onClick={close}
        aria-label="Close event details"
        className="absolute top-3 right-3 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-muted-surface"
      >
        <X aria-hidden="true" size={20} />
      </button>
    </aside>
  )
}
