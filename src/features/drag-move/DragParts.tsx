import type { DropSlot } from '../../core/services/dragMove'
import { formatTimeRange } from '../../core/time/format'
import type { DragMove } from './useDragMove'

/** Refusal alert and the "Moving …" hint shown above a list while dragging. */
export function DragStatus({ drag }: { drag: DragMove }) {
  return (
    <>
      {drag.refusal && (
        <p role="alert" className="mb-3 rounded-lg border-2 border-danger bg-card p-3 font-medium text-danger">
          {drag.refusal}
        </p>
      )}
      {drag.dragging && (
        <p className="mb-3 text-sm text-ink-muted">
          Moving {drag.dragging.title} ({formatTimeRange(drag.dragging.start, drag.dragging.end, drag.zone)}). Drop it on a highlighted free time; its length stays the same.
        </p>
      )}
    </>
  )
}

/**
 * Drop targets with the proposed start and end. Accent tokens only, so they follow every palette, dark mode and both
 * high contrast themes; the hovered target also changes its text ("Drop: …") so the state never depends on color.
 */
export function DropTargets({ drag, slots, label }: { drag: DragMove; slots: readonly DropSlot[] | undefined; label: string }) {
  return (
    <ul aria-label={label} className="mt-1 flex flex-wrap gap-2 not-italic">
      {slots && slots.length > 0 ? (
        slots.map((slot) => (
          // Drag and drop is a pointer enhancement; keyboard users move items with the editor or block dialog (A11Y-010).
           
          <li
            key={slot.start}
            data-drop-target={slot.start}
            {...drag.targetProps(slot)}
            className={`rounded-lg border-2 border-dashed px-2 py-1 text-sm font-medium ${drag.hovered === slot.start ? 'border-solid border-accent bg-accent text-on-accent' : 'border-accent bg-accent-soft text-accent'}`}
          >
            {drag.hovered === slot.start ? 'Drop: ' : ''}
            {formatTimeRange(slot.start, slot.end, drag.zone)}
          </li>
        ))
      ) : (
        <li className="text-sm text-ink-muted italic">No time here fits this item</li>
      )}
    </ul>
  )
}

/** Outline for the card being dragged (no opacity, so its text keeps full contrast). */
export const DRAGGING_CLASS = 'rounded-xl data-[dragging]:outline-2 data-[dragging]:outline-offset-2 data-[dragging]:outline-dashed data-[dragging]:outline-accent'
