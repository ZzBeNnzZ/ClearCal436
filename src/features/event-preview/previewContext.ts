import { createContext } from 'react'
import type { AgendaItem, BlockAgendaItem } from '../../core/agenda/agenda'

export type MoveMode = 'manual' | 'find'

export interface PreviewApi {
  current: AgendaItem | null
  open: (item: AgendaItem, opener: HTMLElement) => void
  close: () => void
  /** Open the keyboard block mover, or suggestions for a new time ("find"), for a task block (FR-013). */
  moveBlock: (item: BlockAgendaItem, mode?: MoveMode) => void
}

export const PreviewContext = createContext<PreviewApi | null>(null)
