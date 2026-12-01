import { createContext } from 'react'
import type { AgendaItem, EventAgendaItem } from '../../core/agenda/agenda'
import type { Id, LocalDate } from '../../core/model/types'

export type ItemType = 'fixed' | 'flexible'

export interface EventEditorApi {
  openCreate: (opts?: { date?: LocalDate; type?: ItemType }) => void
  /** Events open the event form; task blocks open their task. */
  openEdit: (item: AgendaItem) => void
  openEditTask: (taskId: Id) => void
  openDelete: (item: EventAgendaItem) => void
}

export const EventEditorContext = createContext<EventEditorApi | null>(null)
