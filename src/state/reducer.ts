import type { AppSnapshot } from '../core/model/types'
import { mergeDisplayChanges, type DisplayChanges } from '../core/services/preferences'
import type { RepositoryError } from '../data/repository/errors'

export type StoreStatus = 'loading' | 'needs-setup' | 'ready' | 'error'

export interface StoreState {
  status: StoreStatus
  snapshot: AppSnapshot | null
  error: RepositoryError | null
  pending: boolean
  /** Single-level undo target: the snapshot before the last undoable command. */
  undoTarget: AppSnapshot | null
  /** Revision produced by that command. Toast callbacks pass it so an older Undo is refused after a newer change. */
  undoRevision: number | null
  /** Display preferences changed since then by display-only commits. Undo keeps them (see `applyDisplayChanges`). */
  undoKeeps: DisplayChanges
}

/** How a commit affects Undo: record a new target, leave it alone (display-only), or clear it (an undo itself). */
export type UndoUpdate = { kind: 'record'; target: AppSnapshot } | { kind: 'display'; changes: DisplayChanges } | { kind: 'clear' }

export type StoreAction =
  | { type: 'loaded'; snapshot: AppSnapshot }
  | { type: 'needsSetup' }
  | { type: 'loadFailed'; error: RepositoryError }
  | { type: 'pending' }
  | { type: 'committed'; snapshot: AppSnapshot; undo: UndoUpdate }
  | { type: 'commitFailed' }

const NO_UNDO = { undoTarget: null, undoRevision: null, undoKeeps: {} } as const

export const initialStoreState: StoreState = { status: 'loading', snapshot: null, error: null, pending: false, ...NO_UNDO }

function undoStateAfter(state: StoreState, saved: AppSnapshot, update: UndoUpdate): Pick<StoreState, 'undoTarget' | 'undoRevision' | 'undoKeeps'> {
  if (update.kind === 'record') return { undoTarget: update.target, undoRevision: saved.revision, undoKeeps: {} }
  if (update.kind === 'display') return { undoTarget: state.undoTarget, undoRevision: state.undoRevision, undoKeeps: mergeDisplayChanges(state.undoKeeps, update.changes) }
  return NO_UNDO
}

export function storeReducer(state: StoreState, action: StoreAction): StoreState {
  switch (action.type) {
    case 'loaded':
      return { status: 'ready', snapshot: action.snapshot, error: null, pending: false, ...NO_UNDO }
    case 'needsSetup':
      return { status: 'needs-setup', snapshot: null, error: null, pending: false, ...NO_UNDO }
    case 'loadFailed':
      return { status: 'error', snapshot: null, error: action.error, pending: false, ...NO_UNDO }
    case 'pending':
      return { ...state, pending: true }
    case 'committed':
      return { ...state, snapshot: action.snapshot, pending: false, ...undoStateAfter(state, action.snapshot, action.undo) }
    case 'commitFailed':
      return { ...state, pending: false }
  }
}
