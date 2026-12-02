import { useMemo } from 'react'
import type { AgendaItem } from '../../core/agenda/agenda'
import type { Id } from '../../core/model/types'
import { selectBlockConflicts } from '../../state/selectors'
import { useAppSnapshot, useNow } from '../../state/hooks'

/** Future blocks that busy commitments now overlap, keyed by block id. Read-only; nothing moves automatically. */
export function useBlockConflicts(): Map<Id, AgendaItem[]> {
  const snapshot = useAppSnapshot()
  const now = useNow()
  return useMemo(() => new Map(selectBlockConflicts(snapshot, now).map((c) => [c.blockId, c.with])), [snapshot, now])
}
