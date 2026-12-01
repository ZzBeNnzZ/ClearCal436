import { useId, useState } from 'react'
import type { Calendar } from '../../core/model/types'
import type { DeleteCalendarMode } from '../../core/services/calendars'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'

/** Delete with an explicit choice for the calendar's items (FR-004). */
export function DeleteCalendarDialog({
  calendar,
  itemCount,
  others,
  onCancel,
  onConfirm,
}: {
  calendar: Calendar
  itemCount: number
  others: Calendar[]
  onCancel: () => void
  onConfirm: (mode: DeleteCalendarMode) => void
}) {
  const name = useId()
  const selectId = useId()
  const [kind, setKind] = useState<'move' | 'delete-items'>(others.length > 0 ? 'move' : 'delete-items')
  const [target, setTarget] = useState(others[0]?.id ?? '')
  const description = itemCount === 0 ? 'This calendar is empty. You can undo right after deleting.' : `This calendar has ${String(itemCount)} ${itemCount === 1 ? 'item' : 'items'}.`

  return (
    <Dialog
      open
      role="alertdialog"
      title={`Delete ${calendar.name}?`}
      description={description}
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm(itemCount > 0 && kind === 'move' ? { kind: 'move', targetCalendarId: target } : { kind: 'delete-items' })
            }}
          >
            Delete
          </Button>
        </>
      }
    >
      {itemCount > 0 && (
        <fieldset>
          <legend className="mb-1 font-medium">What should happen to its items?</legend>
          {others.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name={name} checked={kind === 'move'} onChange={() => { setKind('move') }} className="size-6 accent-accent" />
                Move them to another calendar
              </label>
              <label htmlFor={selectId} className="sr-only">
                Destination calendar
              </label>
              <select
                id={selectId}
                value={target}
                disabled={kind !== 'move'}
                onChange={(e) => {
                  setTarget(e.target.value)
                }}
                className="min-h-11 rounded-lg border border-line-control bg-card px-3"
              >
                {others.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name={name} checked={kind === 'delete-items'} onChange={() => { setKind('delete-items') }} className="size-6 accent-accent" />
            Delete them too
          </label>
        </fieldset>
      )}
    </Dialog>
  )
}
