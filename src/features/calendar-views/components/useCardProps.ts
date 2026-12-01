import type { AgendaItem } from '../../../core/agenda/agenda'
import type { AppSnapshot } from '../../../core/model/types'
import type { EventCardProps } from '../../event-card'

/** Shared EventCard props for one snapshot, so every view renders cards the same way. */
export function cardPropsFor(snapshot: AppSnapshot, onOpen: EventCardProps['onOpen']) {
  return (item: AgendaItem): EventCardProps => ({
    item,
    category: snapshot.categories.find((c) => c.id === item.categoryId),
    calendarName: snapshot.calendars.find((c) => c.id === item.calendarId)?.name ?? 'Unknown',
    density: snapshot.preferences.density,
    timeZone: snapshot.preferences.timeZone,
    onOpen,
  })
}
