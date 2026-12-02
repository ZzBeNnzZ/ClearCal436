import type { Calendar, Category } from '../../core/model/types'
import { ActionMenu } from '../../shared/ui/ActionMenu'
import { CalendarLabel } from './CalendarLabel'

/** One calendar: visibility checkbox, category icon and name, then the action menu. */
export function CalendarRow({
  calendar,
  category,
  visible,
  onToggle,
  onEdit,
  onDelete,
  registerCheckbox,
}: {
  calendar: Calendar
  category: Category | undefined
  visible: boolean
  onToggle: (visible: boolean) => void
  onEdit: () => void
  onDelete: () => void
  registerCheckbox: (id: string, element: HTMLInputElement | null) => void
}) {
  return (
    <li className="flex items-center gap-1">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-3 py-1 hover:bg-muted-surface">
        <input
          ref={(el) => {
            registerCheckbox(calendar.id, el)
          }}
          type="checkbox"
          checked={visible}
          onChange={(e) => {
            onToggle(e.target.checked)
          }}
          className="size-6 shrink-0 accent-accent"
        />
        <CalendarLabel name={calendar.name} category={category} />
      </label>
      <ActionMenu
        label={`Actions for ${calendar.name}`}
        items={[
          { label: 'Edit calendar', onSelect: onEdit },
          { label: 'Delete calendar', onSelect: onDelete, tone: 'danger' },
        ]}
      />
    </li>
  )
}
