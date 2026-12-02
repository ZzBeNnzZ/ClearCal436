import type { Category } from '../../core/model/types'
import { categoryInk } from '../../shared/styles/categoryInk'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'

/**
 * A calendar's category icon (in its category color) and name. Shared by the sidebar rows and the dialog preview so
 * the preview always looks like the real row. Long names wrap instead of being cut off.
 */
export function CalendarLabel({ name, category, placeholder }: { name: string; category: Category | undefined; placeholder?: string }) {
  const text = name.trim() === '' && placeholder !== undefined ? placeholder : name
  const empty = text !== name
  return (
    <span className="flex min-w-0 items-center gap-2">
      <CategoryIcon name={category?.icon ?? 'Calendar'} size={18} className="shrink-0" style={{ color: category ? categoryInk(category.color) : undefined }} />
      <span className={`min-w-0 break-words [overflow-wrap:anywhere] ${empty ? 'text-ink-muted' : ''}`}>{text}</span>
    </span>
  )
}
