import { createContext } from 'react'
import type { AgendaItem } from '../../core/agenda/agenda'

export interface PreviewApi {
  current: AgendaItem | null
  open: (item: AgendaItem, opener: HTMLElement) => void
  close: () => void
}

export const PreviewContext = createContext<PreviewApi | null>(null)
