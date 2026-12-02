import { ChevronDown, ChevronRight, ListTodo } from 'lucide-react'
import { useId } from 'react'
import { PRIORITY_LABEL } from '../../core/agenda/describe'
import { categoryInk } from '../../shared/styles/categoryInk'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { useAppSnapshot } from '../../state/hooks'
import { cardColorStyle } from '../event-card'

const PRIORITIES = ['high', 'medium', 'low'] as const

/**
 * Labelled key for icons, colors, item types and priority labels (FR-016, EVAL-4). It reuses the same icon,
 * color and badge styles as the cards, and every meaning is given as text (A11Y-003).
 */
export function CalendarLegend() {
  const snapshot = useAppSnapshot()
  const id = useId()
  const sample = cardColorStyle(snapshot.categories[0]?.color ?? '#6B7280')
  const usedBy = (categoryId: string) => snapshot.calendars.filter((c) => c.categoryId === categoryId).map((c) => c.name)

  return (
    <details className="group mt-6 rounded-xl border border-line bg-card">
      {/* Native disclosure keeps its keyboard and expanded state; the chevron matches My calendars (right closed, down open). */}
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 px-4 font-semibold [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" size={18} data-chevron="collapsed" className="shrink-0 group-open:hidden" />
        <ChevronDown aria-hidden="true" size={18} data-chevron="expanded" className="hidden shrink-0 group-open:block" />
        Legend: icons, colors and labels
      </summary>
      <section aria-labelledby={`${id}-heading`} className="flex flex-col gap-4 px-4 pb-4">
        <h2 id={`${id}-heading`} className="sr-only">Legend</h2>

        <div>
          <h3 id={`${id}-categories`} className="mb-2 font-semibold">Categories</h3>
          <ul aria-labelledby={`${id}-categories`} className="flex flex-col gap-2">
            {snapshot.categories.map((category) => {
              const calendars = usedBy(category.id)
              return (
                <li key={category.id} className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1 size-4 shrink-0 rounded border border-line-control" style={{ background: categoryInk(category.color) }} />
                  <CategoryIcon name={category.icon} size={18} className="mt-0.5 shrink-0" style={{ color: categoryInk(category.color) }} />
                  <span>
                    <span data-category-name className="font-medium">{category.name}</span>
                    <span className="block text-sm text-ink-muted">
                      {calendars.length > 0 ? `Used by: ${calendars.join(', ')}` : 'Not used by a calendar yet'}
                    </span>
                  </span>
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <h3 id={`${id}-types`} className="mb-2 font-semibold">Item types</h3>
          <ul aria-labelledby={`${id}-types`} className="flex flex-col gap-2">
            {/* Examples use the real card classes and the first category's color, so they match the cards in every palette. */}
            <li data-legend-type="fixed" className="event-card flex items-center gap-2 rounded-lg border border-line px-2 py-1" style={sample}>
              <span>Fixed event <span className="text-sm text-ink-muted">· solid border, set time</span></span>
            </li>
            <li data-legend-type="flexible" className="event-card event-card--flexible flex items-center gap-2 rounded-lg px-2 py-1" style={sample}>
              <ListTodo aria-hidden="true" size={16} className="shrink-0" />
              <span>Flexible task <span className="text-sm text-ink-muted">· dashed border, time you scheduled</span></span>
            </li>
          </ul>
        </div>

        <div>
          <h3 id={`${id}-priorities`} className="mb-2 font-semibold">Priority labels</h3>
          <ul aria-labelledby={`${id}-priorities`} className="flex flex-wrap gap-2">
            {PRIORITIES.map((p) => (
              <li key={p} className="rounded-full border border-line-control bg-card px-2 text-sm font-medium text-ink">{PRIORITY_LABEL[p]}</li>
            ))}
            <li className="px-1 text-sm text-ink-muted">Unlisted: no label</li>
          </ul>
        </div>
      </section>
    </details>
  )
}
