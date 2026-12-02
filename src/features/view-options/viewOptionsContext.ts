import { createContext } from 'react'

export interface ViewOptionsApi {
  /** The current route shows View options (route `handle.viewOptions`). */
  available: boolean
  /** Viewport is wide enough for the desktop rail. */
  railWide: boolean
  /** The rail is actually on screen: wide, available, expanded, and not replaced by event details. */
  visible: boolean
  /** Toggle (date navigation row): expands or collapses the rail, or opens the dialog on narrow screens. */
  toggle: () => void
  /** Collapse button inside the rail. Focus returns to the toggle. */
  collapse: () => void
  /** Used once by the rail on mount to move focus to its heading after the user expanded it. */
  consumeFocusRequest: () => boolean
  toggleRef: React.RefObject<HTMLButtonElement | null>
}

export const ViewOptionsContext = createContext<ViewOptionsApi | null>(null)
