import type { Ref } from 'react'
import { PRIORITY_LABEL } from '../../../core/agenda/describe'
import { PRIORITIES, type AppSnapshot, type Id, type Priority } from '../../../core/model/types'
import { Field } from '../../../shared/ui/Field'

export const inputClass = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'

export interface SharedValues {
  title: string
  calendarId: Id
  categoryId: Id
  priority: Priority
}

/** Fields shared by fixed events and flexible tasks; their values survive switching the type. */
export function SharedFields({
  snapshot,
  values,
  errors,
  fieldId,
  titleRef,
  onChange,
  onCategoryTouched,
  categoryTouched,
}: {
  snapshot: AppSnapshot
  values: SharedValues
  errors: Partial<Record<'title' | 'calendarId' | 'categoryId', string>>
  fieldId: (field: string) => string
  titleRef: Ref<HTMLInputElement>
  onChange: (patch: Partial<SharedValues>) => void
  onCategoryTouched: () => void
  categoryTouched: boolean
}) {
  const calendars = snapshot.calendars
  // New items in a hidden calendar would not show in any view, so say so where the calendar is chosen.
  const hiddenCalendar = calendars.some((c) => c.id === values.calendarId) && !snapshot.preferences.visibleCalendarIds.includes(values.calendarId)
  const hiddenHint = hiddenCalendar ? { hint: 'This calendar is hidden, so items saved in it will not appear in your views until you show it.' } : {}
  return (
    <>
      <Field label="Title" required id={fieldId('title')} error={errors.title}>
        {(p) => <input {...p} ref={titleRef} type="text" value={values.title} onChange={(e) => { onChange({ title: e.target.value }) }} className={inputClass} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Calendar" id={fieldId('calendarId')} error={errors.calendarId} {...hiddenHint}>
          {(p) => (
            <select
              {...p}
              value={values.calendarId}
              onChange={(e) => {
                const calendar = calendars.find((c) => c.id === e.target.value)
                onChange(categoryTouched || !calendar ? { calendarId: e.target.value } : { calendarId: e.target.value, categoryId: calendar.categoryId })
              }}
              className={inputClass}
            >
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Category" id={fieldId('categoryId')} error={errors.categoryId}>
          {(p) => (
            <select
              {...p}
              value={values.categoryId}
              onChange={(e) => {
                onCategoryTouched()
                onChange({ categoryId: e.target.value })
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
      </div>
      <Field label="Priority">
        {(p) => (
          <select {...p} value={values.priority} onChange={(e) => { onChange({ priority: e.target.value as Priority }) }} className={inputClass}>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {PRIORITY_LABEL[value]?.replace(' priority', '') ?? 'Unlisted'}
              </option>
            ))}
          </select>
        )}
      </Field>
    </>
  )
}
