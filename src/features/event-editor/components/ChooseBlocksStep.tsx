import type { Id, TaskBlock } from '../../../core/model/types'
import { keptMinutes } from './keptMinutes'
import { localDateOf } from '../../../core/time/dates'
import { formatShortDate, formatTimeRange } from '../../../core/time/format'

/**
 * Shown when a duration or deadline change affects scheduled blocks (SPEC §4.4 step 5): the user chooses which blocks
 * stay. Nothing is removed silently; all blocks start selected.
 */
export function ChooseBlocksStep({
  blocks,
  keep,
  totalMinutes,
  deadline,
  timeZone,
  onToggle,
}: {
  blocks: readonly TaskBlock[]
  keep: ReadonlySet<Id>
  totalMinutes: number
  deadline: string | null
  timeZone: string
  onToggle: (blockId: Id, kept: boolean) => void
}) {
  const kept = keptMinutes(blocks, keep)
  const tooMuch = kept > totalMinutes
  return (
    <fieldset className="rounded-lg border-2 border-line-control p-3">
      <legend className="px-1 font-medium">Which blocks should stay?</legend>
      <p className="mb-2 text-sm text-ink-muted">This change affects time you already scheduled. Unchecked blocks are removed when you save.</p>
      <ul>
        {blocks.map((b) => {
          const late = deadline !== null && Date.parse(b.end) > Date.parse(deadline)
          return (
            <li key={b.id}>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={keep.has(b.id)} onChange={(e) => { onToggle(b.id, e.target.checked) }} className="size-6 accent-accent" />
                {formatShortDate(localDateOf(b.start, timeZone))}, {formatTimeRange(b.start, b.end, timeZone)}
                {late && <span className="font-medium text-danger">(after the new deadline)</span>}
              </label>
            </li>
          )
        })}
      </ul>
      <p aria-live="polite" className={tooMuch ? 'font-medium text-danger' : ''}>
        Keeping {kept} of {totalMinutes} minutes
        {tooMuch && <span className="block">Uncheck blocks until the kept time fits the task.</span>}
      </p>
    </fieldset>
  )
}
