import { Check } from 'lucide-react'
import { useId, useState, type SyntheticEvent } from 'react'
import type { Id } from '../../core/model/types'
import { useAppSnapshot } from '../../state/hooks'
import { Button } from '../../shared/ui/Button'
import { Dialog } from '../../shared/ui/Dialog'
import { Field } from '../../shared/ui/Field'
import { CalendarLabel } from './CalendarLabel'
import { effectiveCategories } from '../../core/appearance/palettes'

const inputClass = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'

export interface CalendarFormValues {
  name: string
  categoryId: Id
}

/** Shared add/edit form with a live preview of the sidebar row. `onSubmit` returns a field error message, or null on success. */
export function CalendarFormDialog({
  title,
  submitLabel,
  initial,
  onSubmit,
  onClose,
}: {
  title: string
  submitLabel: string
  initial: CalendarFormValues
  onSubmit: (values: CalendarFormValues) => Promise<string | null>
  onClose: () => void
}) {
  const snapshot = useAppSnapshot()
  const [values, setValues] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const previewId = useId()
  const category = effectiveCategories(snapshot).find((c) => c.id === values.categoryId)

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(await onSubmit(values))
  }

  return (
    <Dialog open title={title} onClose={onClose}>
      <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <Field label="Calendar name" required error={error ?? undefined}>
          {(p) => (
            <input
              {...p}
              type="text"
              maxLength={60}
              placeholder="e.g. CSCE 436, Personal"
              value={values.name}
              onChange={(e) => {
                setValues({ ...values, name: e.target.value })
              }}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Default category" hint="New events in this calendar use this category by default. Individual events can use a different category.">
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
        <div role="group" aria-labelledby={previewId} className="rounded-lg border border-line bg-muted-surface p-3">
          <p id={previewId} className="mb-2 text-sm font-medium text-ink-muted">
            Sidebar preview
          </p>
          <div className="flex min-h-11 items-center gap-3 rounded-lg bg-card px-3 py-1">
            <span aria-hidden="true" className="inline-flex size-6 shrink-0 items-center justify-center rounded border border-accent bg-accent text-on-accent">
              <Check size={16} />
            </span>
            <CalendarLabel name={values.name} category={category} placeholder="Calendar name" />
          </div>
          <span className="sr-only">{category?.name ?? 'Other'} category</span>
        </div>
        <div className="flex flex-wrap justify-end gap-3">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
