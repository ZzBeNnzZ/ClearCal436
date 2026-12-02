import { SquareCheck, Square } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from '../../shared/ui/Button'

/**
 * Select all / Deselect all as equal-width outlined buttons. They sit side by side when the column is wide enough
 * and stack otherwise. A button that has nothing to do is disabled.
 */
export function CalendarBulkControls({
  allVisible,
  noneVisible,
  onSelectAll,
  onDeselectAll,
  selectAllRef,
  deselectAllRef,
}: {
  allVisible: boolean
  noneVisible: boolean
  onSelectAll: () => void
  onDeselectAll: () => void
  selectAllRef: Ref<HTMLButtonElement>
  deselectAllRef: Ref<HTMLButtonElement>
}) {
  const className = 'w-full min-w-0 px-2! text-sm leading-tight'
  return (
    <div className="mb-2 grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-2">
      <Button ref={selectAllRef} className={className} disabled={allVisible} onClick={onSelectAll}>
        <SquareCheck aria-hidden="true" size={16} className="shrink-0" />
        Select all
      </Button>
      <Button ref={deselectAllRef} className={className} disabled={noneVisible} onClick={onDeselectAll}>
        <Square aria-hidden="true" size={16} className="shrink-0" />
        Deselect all
      </Button>
    </div>
  )
}
