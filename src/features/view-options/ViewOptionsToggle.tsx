import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { VIEW_OPTIONS_PANEL_ID } from './layout'
import { useViewOptions } from './useViewOptions'

/** Control for View options, placed in the date navigation row. Its label is constant; `aria-expanded` carries the state (WCAG 2.5.3). */
export function ViewOptionsToggle() {
  const { available, railWide, visible, toggle, toggleRef } = useViewOptions()
  if (!available) return null
  const Icon = railWide && visible ? PanelRightClose : PanelRightOpen
  return (
    <button
      ref={toggleRef}
      type="button"
      onClick={toggle}
      aria-expanded={railWide ? visible : undefined}
      aria-controls={railWide && visible ? VIEW_OPTIONS_PANEL_ID : undefined}
      aria-haspopup={railWide ? undefined : 'dialog'}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-control px-3 font-medium text-ink hover:bg-muted-surface"
    >
      <Icon aria-hidden="true" size={20} />
      View options
    </button>
  )
}
