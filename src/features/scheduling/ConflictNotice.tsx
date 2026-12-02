import { TriangleAlert } from 'lucide-react'
import type { AgendaItem } from '../../core/agenda/agenda'
import { Button } from '../../shared/ui/Button'
import { conflictText } from './conflictText'

/** Icon + text warning (never color alone) with the user's way out; nothing is rescheduled automatically. */
export function ConflictNotice({ items, timeZone, blockLabel, onFindNewTime }: {
  items: readonly AgendaItem[]
  timeZone: string
  /** Hidden context for the button name when several blocks are listed, e.g. "Wed, Dec 2, 11:00 AM – 2:00 PM". */
  blockLabel?: string
  onFindNewTime?: () => void
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border-2 border-danger p-3">
      <p className="flex items-start gap-2 font-medium">
        <TriangleAlert aria-hidden="true" size={20} className="mt-0.5 shrink-0 text-danger" />
        <span>{conflictText(items, timeZone)}</span>
      </p>
      {onFindNewTime && (
        <Button onClick={onFindNewTime}>
          Find a new time{blockLabel && <span className="sr-only"> for the block on {blockLabel}</span>}
        </Button>
      )}
    </div>
  )
}
