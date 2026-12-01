import type { RepeatDraft, RepeatEnds } from '../../../core/services/events'
import type { LocalDate } from '../../../core/model/types'
import { weekdayOf } from '../../../core/time/dates'
import { WEEKDAY_NAMES } from '../../../core/time/format'

const inputClass = 'min-h-11 rounded-lg border border-line-control bg-card px-3'

export interface RepeatErrors {
  weekdays?: string | undefined
  interval?: string | undefined
  count?: string | undefined
  date?: string | undefined
}

/** Repeat settings as native fieldsets and radios (A11Y-005). Field ids are stable for the error summary. */
export function RepeatFields({
  idPrefix,
  repeat,
  firstDate,
  errors,
  onChange,
}: {
  idPrefix: string
  repeat: RepeatDraft
  firstDate: LocalDate
  errors: RepeatErrors
  onChange: (repeat: RepeatDraft) => void
}) {
  const kind = repeat.kind
  const choose = (next: RepeatDraft['kind']) => {
    if (next === 'none') onChange({ kind: 'none' })
    else if (repeat.kind === 'none') onChange({ kind: next, interval: 1, weekdays: [weekdayOf(firstDate)], ends: { kind: 'never' } })
    else onChange({ ...repeat, kind: next })
  }
  const setEnds = (ends: RepeatEnds) => {
    if (repeat.kind !== 'none') onChange({ ...repeat, ends })
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 font-medium">Repeat</legend>
      <div className="flex flex-wrap gap-4">
        {(['none', 'daily', 'weekly'] as const).map((k) => (
          <label key={k} className="flex min-h-11 items-center gap-2">
            <input type="radio" name={`${idPrefix}-repeat`} checked={kind === k} onChange={() => { choose(k) }} className="size-6 accent-accent" />
            {k === 'none' ? 'Does not repeat' : k === 'daily' ? 'Daily' : 'Weekly'}
          </label>
        ))}
      </div>

      {repeat.kind !== 'none' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`${idPrefix}-interval`}>Every</label>
            <input
              id={`${idPrefix}-interval`}
              type="number"
              min={1}
              max={365}
              value={Number.isNaN(repeat.interval) ? '' : repeat.interval}
              aria-invalid={errors.interval ? true : undefined}
              aria-describedby={errors.interval ? `${idPrefix}-interval-error` : undefined}
              onChange={(e) => { onChange({ ...repeat, interval: e.target.valueAsNumber }) }}
              className={`${inputClass} w-24`}
            />
            <span>{repeat.kind === 'daily' ? 'day(s)' : 'week(s)'}</span>
            {errors.interval && <p id={`${idPrefix}-interval-error`} className="w-full text-sm text-danger"><span className="sr-only">Error:</span> {errors.interval}</p>}
          </div>

          {repeat.kind === 'weekly' && (
            <fieldset id={`${idPrefix}-weekdays`} tabIndex={-1} aria-describedby={errors.weekdays ? `${idPrefix}-weekdays-error` : undefined}>
              <legend className="mb-1 font-medium">Repeat on</legend>
              <div className="flex flex-wrap gap-x-4">
                {WEEKDAY_NAMES.map((name, day) => (
                  <label key={name} className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={repeat.weekdays.includes(day)}
                      onChange={(e) => {
                        const weekdays = e.target.checked ? [...repeat.weekdays, day] : repeat.weekdays.filter((d) => d !== day)
                        onChange({ ...repeat, weekdays })
                      }}
                      className="size-6 accent-accent"
                    />
                    {name}
                  </label>
                ))}
              </div>
              {errors.weekdays && <p id={`${idPrefix}-weekdays-error`} className="text-sm text-danger"><span className="sr-only">Error:</span> {errors.weekdays}</p>}
            </fieldset>
          )}

          <fieldset>
            <legend className="mb-1 font-medium">Ends</legend>
            <div className="flex flex-col gap-2">
              <label className="flex min-h-11 items-center gap-2">
                <input type="radio" name={`${idPrefix}-ends`} checked={repeat.ends.kind === 'never'} onChange={() => { setEnds({ kind: 'never' }) }} className="size-6 accent-accent" />
                Never
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-h-11 items-center gap-2">
                  <input type="radio" name={`${idPrefix}-ends`} checked={repeat.ends.kind === 'on'} onChange={() => { setEnds({ kind: 'on', date: firstDate }) }} className="size-6 accent-accent" />
                  On a date
                </label>
                {repeat.ends.kind === 'on' && (
                  <>
                    <label htmlFor={`${idPrefix}-until`} className="sr-only">Last repeat date</label>
                    <input
                      id={`${idPrefix}-until`}
                      type="date"
                      value={repeat.ends.date}
                      aria-invalid={errors.date ? true : undefined}
                      onChange={(e) => { setEnds({ kind: 'on', date: e.target.value }) }}
                      className={inputClass}
                    />
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-h-11 items-center gap-2">
                  <input type="radio" name={`${idPrefix}-ends`} checked={repeat.ends.kind === 'after'} onChange={() => { setEnds({ kind: 'after', count: 10 }) }} className="size-6 accent-accent" />
                  After a number of times
                </label>
                {repeat.ends.kind === 'after' && (
                  <>
                    <label htmlFor={`${idPrefix}-count`} className="sr-only">Number of times</label>
                    <input
                      id={`${idPrefix}-count`}
                      type="number"
                      min={1}
                      max={365}
                      value={Number.isNaN(repeat.ends.count) ? '' : repeat.ends.count}
                      aria-invalid={errors.count ? true : undefined}
                      onChange={(e) => { setEnds({ kind: 'after', count: e.target.valueAsNumber }) }}
                      className={`${inputClass} w-24`}
                    />
                    <span>times</span>
                  </>
                )}
              </div>
              {(errors.date ?? errors.count) && <p className="text-sm text-danger"><span className="sr-only">Error:</span> {errors.date ?? errors.count}</p>}
            </div>
          </fieldset>
        </>
      )}
    </fieldset>
  )
}
