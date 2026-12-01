import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useId, type ChangeEvent } from 'react'
import type { LocalDate } from '../../core/model/types'
import { isValidLocalDate } from '../../core/time/calendarGrid'

export interface DateNavigatorProps {
  unit: 'day' | 'week' | 'month'
  /** Visible period label, e.g. "Wednesday, December 2" or "December 2026". */
  label: string
  date: LocalDate
  atToday: boolean
  onPrevious: () => void
  onNext: () => void
  onToday: () => void
  onPick: (date: LocalDate) => void
}

const stepButton =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line-control bg-card text-ink hover:bg-muted-surface'

/** Previous / Today / Next plus a "Go to date" field. The period label is announced politely when it changes. */
export function DateNavigator({ unit, label, date, atToday, onPrevious, onNext, onToday, onPick }: DateNavigatorProps) {
  const inputId = useId()

  function pick(e: ChangeEvent<HTMLInputElement>) {
    if (isValidLocalDate(e.target.value)) onPick(e.target.value)
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onPrevious} aria-label={`Previous ${unit}`} className={stepButton}>
          <ChevronLeft aria-hidden="true" size={20} />
        </button>
        <button type="button" onClick={onToday} disabled={atToday} className={`${stepButton} px-4 font-medium disabled:opacity-60`}>
          Today
        </button>
        <button type="button" onClick={onNext} aria-label={`Next ${unit}`} className={stepButton}>
          <ChevronRight aria-hidden="true" size={20} />
        </button>
      </div>
      <p aria-live="polite" className="text-lg font-semibold">
        {label}
      </p>
      <div className="flex items-center gap-2 sm:ml-auto">
        <label htmlFor={inputId} className="text-sm font-medium">
          Go to date
        </label>
        <input id={inputId} type="date" value={date} onChange={pick} className="min-h-11 rounded-lg border border-line-control bg-card px-2" />
      </div>
    </div>
  )
}
