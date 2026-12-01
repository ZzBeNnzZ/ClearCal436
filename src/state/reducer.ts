import type { AppSnapshot } from '../core/model/types'
import type { RepositoryError } from '../data/repository/errors'

export type StoreStatus = 'loading' | 'needs-setup' | 'ready' | 'error'

export interface StoreState {
  status: StoreStatus
  snapshot: AppSnapshot | null
  error: RepositoryError | null
  pending: boolean
  /** Single-level undo target: the snapshot before the last committed command. */
  undoTarget: AppSnapshot | null
}

export type StoreAction =
  | { type: 'loaded'; snapshot: AppSnapshot }
  | { type: 'needsSetup' }
  | { type: 'loadFailed'; error: RepositoryError }
  | { type: 'pending' }
  | { type: 'committed'; snapshot: AppSnapshot; undoTarget: AppSnapshot | null }
  | { type: 'commitFailed' }

export const initialStoreState: StoreState = { status: 'loading', snapshot: null, error: null, pending: false, undoTarget: null }

export function storeReducer(state: StoreState, action: StoreAction): StoreState {
  switch (action.type) {
    case 'loaded':
      return { status: 'ready', snapshot: action.snapshot, error: null, pending: false, undoTarget: null }
    case 'needsSetup':
      return { status: 'needs-setup', snapshot: null, error: null, pending: false, undoTarget: null }
    case 'loadFailed':
      return { status: 'error', snapshot: null, error: action.error, pending: false, undoTarget: null }
    case 'pending':
      return { ...state, pending: true }
    case 'committed':
      return { ...state, snapshot: action.snapshot, pending: false, undoTarget: action.undoTarget }
    case 'commitFailed':
      return { ...state, pending: false }
  }
}
