import { useEffect, useRef } from 'react'
import { PRIORITY_NAME } from '../../core/agenda/displayFilters'
import { PRIORITIES, type Priority } from '../../core/model/types'
import { setVisiblePriorities } from '../../core/services/preferences'
import { useAppSnapshot } from '../../state/hooks'
import { useFilterCommand } from './useFilterCommand'

const box = 'size-6 shrink-0 accent-accent'

/** Priority checkboxes with an "All priorities" checkbox that shows a mixed state (FR-016). */
export function PriorityFilter({ weeks = false }: { weeks?: boolean }) {
  const visible = useAppSnapshot().preferences.visiblePriorities
  const change = useFilterCommand({ weeks })
  const allRef = useRef<HTMLInputElement>(null)
  const allShown = PRIORITIES.every((p) => visible.includes(p))
  const someShown = visible.length > 0 && !allShown
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = someShown
  }, [someShown])

  const toggle = (p: Priority) => void change(setVisiblePriorities(visible.includes(p) ? visible.filter((v) => v !== p) : [...visible, p]))

  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-semibold">Priority</legend>
      <label className="flex min-h-11 items-center gap-2">
        <input ref={allRef} type="checkbox" className={box} checked={allShown} onChange={() => void change(setVisiblePriorities(allShown ? [] : [...PRIORITIES]))} />
        All priorities
      </label>
      {PRIORITIES.map((p) => (
        <label key={p} className="flex min-h-11 items-center gap-2 pl-6">
          <input type="checkbox" className={box} checked={visible.includes(p)} onChange={() => { toggle(p) }} />
          {PRIORITY_NAME[p]}
        </label>
      ))}
    </fieldset>
  )
}
