import { createContext } from 'react'
import type { AgendaItem } from '../../core/agenda/agenda'
import type { LocalDate } from '../../core/model/types'

export interface EventEditorApi {
  openCreate: (opts?: { date?: LocalDate }) => void
  openEdit: (item: AgendaItem) => void
  openDelete: (item: AgendaItem) => void
}

export const EventEditorContext = createContext<EventEditorApi | null>(null)
