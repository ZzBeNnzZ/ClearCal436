import type { MouseEvent } from 'react'
import { itemDayLabel, itemTimeText, PRIORITY_LABEL } from '../../core/agenda/describe'
import type { AgendaItem } from '../../core/agenda/agenda'
import type { Category, Density } from '../../core/model/types'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'

export interface EventCardProps {
  item: AgendaItem
  category: Category | undefined
  calendarName: string
  density: Density
  timeZone: string
  onOpen: (item: AgendaItem, opener: HTMLElement) => void
  /** Month cells: time and title on one line. */
  compact?: boolean
}

/**
 * One card for every view (SPEC §9.2 reuse). The button's accessible name is its visible text plus hidden context
 * (A11Y-008, WCAG 2.5.3); extra details sit outside the button but inside its stretched click area.
 */
export function EventCard({ item, category, calendarName, density, timeZone, onOpen, compact = false }: EventCardProps) {
  const color = category?.color ?? '#6B7280'
  const categoryName = category?.name ?? 'Other'
  const priority = PRIORITY_LABEL[item.priority]
  const event = item.occurrence.event
  const showBalanced = !compact && density !== 'minimal'
  const showDetailed = !compact && density === 'detailed'

  function open(e: MouseEvent<HTMLButtonElement>) {
    onOpen(item, e.currentTarget)
  }

  return (
    <div
      className={`relative flex flex-col rounded-xl border border-line text-ink ${compact ? 'px-2 py-1 text-sm' : 'gap-1 px-3 py-2'}`}
      style={{ borderInlineStartColor: color, borderInlineStartWidth: 4, background: `color-mix(in srgb, ${color} 12%, white)` }}
    >
      <button
        type="button"
        onClick={open}
        className={`flex min-h-6 items-center gap-2 text-left after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus ${compact ? 'truncate' : 'min-h-8'}`}
      >
        <span className="sr-only">{itemDayLabel(item)},</span>{' '}
        <time dateTime={item.start} className={`shrink-0 tabular-nums ${compact ? 'text-xs' : 'text-sm'} text-ink-muted`}>
          {itemTimeText(item, timeZone)}
        </time>
        <span className="sr-only">,</span>{' '}
        <CategoryIcon name={category?.icon ?? 'Calendar'} size={compact ? 14 : 18} className="shrink-0" style={{ color }} />
        <span className={`font-medium ${compact ? 'truncate' : ''}`}>{item.title}</span>
        <span className="sr-only">
          , {categoryName} category{priority ? `, ${priority}` : ''}
        </span>
      </button>

      {showBalanced && (event.location !== undefined || event.tags.length > 0 || priority) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
          {priority && <span className="rounded-full border border-line-control bg-card px-2 font-medium text-ink">{priority}</span>}
          {event.location !== undefined && <span>{event.location}</span>}
          {event.tags.slice(0, showDetailed ? undefined : 2).map((tag) => (
            <span key={tag} className="rounded-full bg-card px-2">
              {tag}
            </span>
          ))}
        </p>
      )}

      {showDetailed && (
        <>
          <p className="text-sm text-ink-muted">
            {categoryName} · {calendarName} calendar · <span>Fixed event</span>
          </p>
          {event.description !== undefined && <p className="line-clamp-2 text-sm">{event.description}</p>}
        </>
      )}
    </div>
  )
}
