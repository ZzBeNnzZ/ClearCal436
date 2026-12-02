import { PanelRightClose } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useViewOptions } from './useViewOptions'
import { ViewOptionsContent } from './ViewOptionsContent'
import { VIEW_OPTIONS_PANEL_ID } from './layout'

/**
 * Desktop right rail (FR-014, SPEC §2.1). Renders only while it is visible; the shell's shared right column shows
 * either this or the event details, never both. Narrow screens use the dialog owned by the provider instead.
 */
export function ViewOptionsPanel() {
  const { visible, collapse, consumeFocusRequest } = useViewOptions()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // The rail comes after <main> in reading order, so after the user expands it, focus goes to its heading.
  useEffect(() => {
    if (visible && consumeFocusRequest()) headingRef.current?.focus()
  }, [visible, consumeFocusRequest])

  if (!visible) return null
  return (
    <aside id={VIEW_OPTIONS_PANEL_ID} aria-label="View options" className="rounded-xl border border-line bg-muted-surface p-4">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-3">
        <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold text-ink">
          View options
        </h2>
        <button
          type="button"
          onClick={collapse}
          aria-label="Collapse view options panel"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink hover:bg-card"
        >
          <PanelRightClose aria-hidden="true" size={20} />
        </button>
      </div>
      <ViewOptionsContent />
    </aside>
  )
}
