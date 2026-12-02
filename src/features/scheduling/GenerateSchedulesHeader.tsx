import { CalendarClock } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '../../shared/ui/Button'
import { PageHeading } from '../../shared/ui/PageHeading'
import { useAppSnapshot, useNow } from '../../state/hooks'
import { schedulable } from './model'
import { ScheduleDialog } from './ScheduleDialog'

/**
 * A page heading with the batch "Generate schedules" button at its top right (Tasks, Today, Calendar). The button,
 * eligibility text and dialog are the same everywhere; the dialog never navigates, so the page keeps its date and view.
 */
export function GenerateSchedulesHeader({ title }: { title: string }) {
  const snapshot = useAppSnapshot()
  const now = useNow()
  const [open, setOpen] = useState(false)
  const reasonId = useId()
  const info = schedulable(snapshot, now)
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <PageHeading title={title} />
        <Button variant="primary" disabled={!info.canGenerate} aria-describedby={info.reason ? reasonId : undefined} onClick={() => { setOpen(true) }}>
          <CalendarClock size={18} aria-hidden="true" />Generate schedules
        </Button>
      </div>
      {info.reason && <p id={reasonId} className="-mt-2 mb-4 text-ink-muted">{info.reason}</p>}
      {open && <ScheduleDialog onClose={() => { setOpen(false) }} />}
    </>
  )
}
