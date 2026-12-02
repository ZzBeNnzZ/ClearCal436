import { ListTodo, TriangleAlert } from 'lucide-react'
import type { MouseEvent } from 'react'
import { itemDayLabel, itemTimeText, PRIORITY_LABEL } from '../../core/agenda/describe'
import type { AgendaItem } from '../../core/agenda/agenda'
import type { Category, Density } from '../../core/model/types'
import { localDateOf } from '../../core/time/dates'
import { formatShortDate, formatTime } from '../../core/time/format'
import { categoryInk, categoryTint } from '../../shared/styles/categoryInk'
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
  /** Titles of commitments that now overlap this task block (SPEC §4.3). */
  conflictWith?: readonly string[] | undefined
  /** Task status for blocks in Detailed, e.g. "Partly scheduled · 2 hours left". */
  blockStatus?: string | undefined
}

/**
 * One card for every view (SPEC §9.2 reuse), for fixed events and flexible task blocks alike. The button's accessible
 * name is its visible text plus hidden context (A11Y-008, WCAG 2.5.3); extra details sit outside the button but inside
 * its stretched click area. Item type is shown as text, never by color alone (SPEC §5.1).
 */
export function EventCard({ item, category, calendarName, density, timeZone, onOpen, compact = false, conflictWith, blockStatus }: EventCardProps) {
  const color = category?.color ?? '#6B7280'
  const categoryName = category?.name ?? 'Other'
  const priority = PRIORITY_LABEL[item.priority]
  const isBlock = item.kind === 'block'
  const details = item.kind === 'event' ? item.occurrence.event : item.task
  const blockLabel = isBlock ? `flexible task block ${String(item.blockIndex)} of ${String(item.blockCount)}` : null
  const showBalanced = !compact && density !== 'minimal'
  const showDetailed = !compact && density === 'detailed'
  const conflict = conflictWith?.length ? `Conflicts with ${conflictWith.join(' and ')}` : null

  function open(e: MouseEvent<HTMLButtonElement>) {
    onOpen(item, e.currentTarget)
  }

  return (
    <div
      className={`event-card relative flex flex-col rounded-xl border text-ink ${isBlock ? 'border-dashed border-line-control' : 'border-line'} ${compact ? 'px-2 py-1 text-sm' : 'gap-1 px-3 py-2'}`}
      style={{ borderInlineStartColor: categoryInk(color), borderInlineStartWidth: 4, borderInlineStartStyle: 'solid', background: categoryTint(color, isBlock ? 6 : 12) }}
    >
      <button
        type="button"
        onClick={open}
        className={`flex min-h-6 items-center gap-2 text-left after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus ${compact ? 'truncate' : 'min-h-8'}`}
      >
        <span className="sr-only">{itemDayLabel(item, timeZone)},</span>{' '}
        {/* Hidden separators live inside the visible elements: in a flex button, browsers pad separate children with spaces. */}
        <time dateTime={item.start} className={`shrink-0 tabular-nums ${compact ? 'text-xs' : 'text-sm'} text-ink-muted`}>
          {itemTimeText(item, timeZone)}
          <span className="sr-only">,</span>
        </time>{' '}
        <CategoryIcon name={category?.icon ?? 'Calendar'} size={compact ? 14 : 18} className="shrink-0" style={{ color: categoryInk(color) }} />
        <span className={`font-medium ${compact ? 'truncate' : ''}`}>
          {item.title}
          <span className="sr-only">
            , {categoryName} category{priority ? `, ${priority}` : ''}
            {blockLabel ? `, ${blockLabel}` : ''}
            {conflictWith?.length ? `, conflicts with ${conflictWith.join(' and ')}` : ''}
          </span>
        </span>
      </button>

      {isBlock && (
        <p className={`flex items-center gap-1 text-ink-muted ${compact ? 'text-xs' : 'text-sm'}`}>
          <ListTodo aria-hidden="true" size={compact ? 12 : 16} className="shrink-0" />
          <span className={compact ? 'sr-only' : ''}>Flexible task</span>
          {!compact && (
            <span>
              · Block {item.blockIndex} of {item.blockCount}
            </span>
          )}
        </p>
      )}

      {conflict && (
        <p aria-hidden="true" className={`flex items-center gap-1 font-medium text-danger ${compact ? 'text-xs' : 'text-sm'}`}>
          <TriangleAlert size={compact ? 12 : 16} className="shrink-0" />
          <span className={compact ? 'sr-only' : ''}>{conflict}</span>
        </p>
      )}

      {showBalanced && (details.location !== undefined || details.tags.length > 0 || priority) && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
          {priority && <span className="rounded-full border border-line-control bg-card px-2 font-medium text-ink">{priority}</span>}
          {details.location !== undefined && <span>{details.location}</span>}
          {details.tags.slice(0, showDetailed ? undefined : 2).map((tag) => (
            <span key={tag} className="rounded-full bg-card px-2">
              {tag}
            </span>
          ))}
        </p>
      )}

      {showDetailed && (
        <>
          <p className="text-sm text-ink-muted">
            {categoryName} · {calendarName} calendar{item.kind === 'event' && <> · <span>Fixed event</span></>}
          </p>
          {item.kind === 'block' && (
            <p className="text-sm text-ink-muted">
              Due {formatShortDate(localDateOf(item.task.deadline, timeZone))}, {formatTime(item.task.deadline, timeZone)}
            </p>
          )}
          {blockStatus && <p className="text-sm text-ink-muted">{blockStatus}</p>}
          {details.description !== undefined && <p className="line-clamp-2 text-sm">{details.description}</p>}
        </>
      )}
    </div>
  )
}
