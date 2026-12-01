import { useState, type SyntheticEvent } from 'react'
import type { Id } from '../../core/model/types'
import { useAppSnapshot } from '../../state/hooks'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { Field } from '../../shared/ui/Field'

const inputClass = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'

export interface CalendarFormValues {
  name: string
  categoryId: Id
}

/** Shared add/manage form. `onSubmit` returns a field error message, or null on success. */
export function CalendarFormDialog({
  title,
  submitLabel,
  initial,
  onSubmit,
  onClose,
  onDelete,
}: {
  title: string
  submitLabel: string
  initial: CalendarFormValues
  onSubmit: (values: CalendarFormValues) => Promise<string | null>
  onClose: () => void
  onDelete?: () => void
}) {
  const snapshot = useAppSnapshot()
  const [values, setValues] = useState(initial)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(await onSubmit(values))
  }

  return (
    <Dialog open title={title} onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <Field label="Name" required error={error ?? undefined}>
          {(p) => (
            <input
              {...p}
              type="text"
              maxLength={60}
              value={values.name}
              onChange={(e) => {
                setValues({ ...values, name: e.target.value })
              }}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Category" hint="New events in this calendar start with this category.">
          {(p) => (
            <select
              {...p}
              value={values.categoryId}
              onChange={(e) => {
                setValues({ ...values, categoryId: e.target.value })
              }}
              className={inputClass}
            >
              {snapshot.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          {onDelete && (
            <Button variant="danger" onClick={onDelete}>
              Delete calendar
            </Button>
          )}
          <div className="ml-auto flex gap-3">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary">
              {submitLabel}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}
