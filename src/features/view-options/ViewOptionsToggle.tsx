import { PanelRightClose, PanelRightOpen } from 'lucide-react'
import { VIEW_OPTIONS_PANEL_ID } from './layout'
import { useViewOptions } from './useViewOptions'

/**
 * Control for View options, placed in the date navigation row. The label and icon follow what the button will do:
 * "Hide view options" while the rail is visible, otherwise "View options" (also while event details cover the rail).
 * `aria-expanded` is kept as well. The label is exactly the visible text (WCAG 2.5.3).
 */
export function ViewOptionsToggle() {
  const { available, railWide, visible, toggle, toggleRef } = useViewOptions()
  if (!available) return null
  const showing = railWide && visible
  const Icon = showing ? PanelRightClose : PanelRightOpen
  return (
    <button
      ref={toggleRef}
      type="button"
      onClick={toggle}
      aria-expanded={railWide ? visible : undefined}
      aria-controls={railWide && visible ? VIEW_OPTIONS_PANEL_ID : undefined}
      aria-haspopup={railWide ? undefined : 'dialog'}
      className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg border border-line-control px-3 py-1 text-left font-medium text-ink hover:bg-muted-surface"
    >
      <Icon aria-hidden="true" size={20} className="shrink-0" />
      {showing ? 'Hide view options' : 'View options'}
    </button>
  )
}
