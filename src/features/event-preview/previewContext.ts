import { createContext } from 'react'
import type { AgendaItem, BlockAgendaItem } from '../../core/agenda/agenda'

export interface PreviewApi {
  current: AgendaItem | null
  open: (item: AgendaItem, opener: HTMLElement) => void
  close: () => void
  /** Open the keyboard block mover for a task block (FR-013). */
  moveBlock: (item: BlockAgendaItem) => void
}

export const PreviewContext = createContext<PreviewApi | null>(null)
