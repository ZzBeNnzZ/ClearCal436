import { useId, useState } from 'react'
import type { EventAgendaItem } from '../../core/agenda/agenda'
import type { EditScope } from '../../core/services/events'
import { formatShortDate } from '../../core/time/format'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'

/** Confirm deleting a repeating event, with explicit occurrence/series scope (FR-009, §14.4 #4). */
export function DeleteEventDialog({ item, onCancel, onConfirm }: { item: EventAgendaItem; onCancel: () => void; onConfirm: (scope: EditScope) => void }) {
  const [scope, setScope] = useState<EditScope>('occurrence')
  const name = useId()
  return (
    <Dialog
      open
      role="alertdialog"
      title={`Delete ${item.title}?`}
      description="This is a repeating event. You can undo right after deleting."
      onClose={onCancel}
      footer={
        <>
          <Button onClick={onCancel}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm(scope)
            }}
          >
            Delete
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="mb-1 font-medium">Delete</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" name={name} checked={scope === 'occurrence'} onChange={() => { setScope('occurrence') }} className="size-6 accent-accent" />
          Only this event ({formatShortDate(item.occurrence.startDate)})
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" name={name} checked={scope === 'series'} onChange={() => { setScope('series') }} className="size-6 accent-accent" />
          All events in the series
        </label>
      </fieldset>
    </Dialog>
  )
}
