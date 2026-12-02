import type { AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot, Id } from '../../../core/model/types'
import type { EventCardProps } from '../../event-card'

/** Shared EventCard props for one snapshot, so every view renders cards the same way. */
export function cardPropsFor(snapshot: AppSnapshot, onOpen: EventCardProps['onOpen'], conflicts?: ReadonlyMap<Id, readonly AgendaItem[]>) {
  return (item: AgendaItem): EventCardProps => ({
    item,
    category: snapshot.categories.find((c) => c.id === item.categoryId),
    calendarName: snapshot.calendars.find((c) => c.id === item.calendarId)?.name ?? 'Unknown',
    density: snapshot.preferences.density,
    timeZone: snapshot.preferences.timeZone,
    onOpen,
    conflictWith: item.kind === 'block' ? conflicts?.get(item.blockId)?.map((c) => c.title) : undefined,
  })
}
