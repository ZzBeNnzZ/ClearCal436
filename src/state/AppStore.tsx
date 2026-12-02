import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { AppSnapshot } from '../core/model/types'
import type { SnapshotCommand } from '../core/services/command'
import { applyDisplayChanges, displayPreferenceChanges } from '../core/services/preferences'
import { err, ok, type Result } from '../core/services/result'
import type { CalendarRepository, WorkspaceSeed } from '../data/repository/CalendarRepository'
import { RepositoryError } from '../data/repository/errors'
import { AppStoreContext, type AppStoreValue, type CommandFailure, type RunOptions } from './context'
import { initialStoreState, storeReducer, type UndoUpdate } from './reducer'

function asRepositoryError(error: unknown): RepositoryError {
  if (error instanceof RepositoryError) return error
  return new RepositoryError('unavailable', 'Something went wrong while saving. Your previous data is unchanged.', { cause: error })
}

/** The one canonical store (SPEC §6.1). Every view reads from here; every write goes through the repository. */
export function AppStoreProvider({ repository, children }: { repository: CalendarRepository; children: ReactNode }) {
  const [state, dispatch] = useReducer(storeReducer, initialStoreState)
  // Commands read the latest state through a ref so callbacks stay stable and never commit from a stale snapshot.
  const stateRef = useRef(state)
  useLayoutEffect(() => {
    stateRef.current = state
  }, [state])

  const reload = useCallback(async () => {
    try {
      const snapshot = await repository.load()
      dispatch(snapshot ? { type: 'loaded', snapshot } : { type: 'needsSetup' })
    } catch (error) {
      dispatch({ type: 'loadFailed', error: asRepositoryError(error) })
    }
  }, [repository])

  useEffect(() => {
    void reload()
    return repository.subscribe(() => {
      void reload()
    })
  }, [repository, reload])

  const commit = useCallback(
    async (next: AppSnapshot, undo: UndoUpdate): Promise<Result<AppSnapshot, CommandFailure>> => {
      const current = stateRef.current.snapshot
      if (!current) return err(new RepositoryError('empty', 'Your calendar is not loaded yet.'))
      dispatch({ type: 'pending' })
      try {
        const saved = await repository.commit(next, current.revision)
        dispatch({ type: 'committed', snapshot: saved, undo })
        return ok(saved)
      } catch (error) {
        dispatch({ type: 'commitFailed' })
        return err(asRepositoryError(error))
      }
    },
    [repository],
  )

  const run = useCallback(
    async (command: SnapshotCommand, options?: RunOptions) => {
      const current = stateRef.current.snapshot
      if (!current) return err(new RepositoryError('empty', 'Your calendar is not loaded yet.'))
      const next = command(current)
      if (!next.ok) return err(next.error)
      // Display-only commits leave the undo history alone; anything else is recorded as usual.
      const changes = options?.undoable === false ? displayPreferenceChanges(current, next.value) : null
      return commit(next.value, changes ? { kind: 'display', changes } : { kind: 'record', target: current })
    },
    [commit],
  )

  const undo = useCallback(async (expectedRevision?: number) => {
    const { undoTarget, undoRevision, undoKeeps } = stateRef.current
    if (expectedRevision !== undefined && undoRevision !== expectedRevision) {
      return err(new RepositoryError('conflict', 'A newer change has been saved. This action can no longer be undone.'))
    }
    if (!undoTarget) return err(new RepositoryError('empty', 'There is nothing to undo.'))
    // Restore the data but keep any view settings the user changed since (density, panel state).
    return commit(applyDisplayChanges(undoTarget, undoKeeps), { kind: 'clear' })
  }, [commit])

  const startWorkspace = useCallback(
    async (seed: WorkspaceSeed): Promise<Result<AppSnapshot, RepositoryError>> => {
      dispatch({ type: 'pending' })
      try {
        const snapshot = await repository.reset(seed)
        dispatch({ type: 'loaded', snapshot })
        return ok(snapshot)
      } catch (error) {
        dispatch({ type: 'commitFailed' })
        return err(asRepositoryError(error))
      }
    },
    [repository],
  )

  const value = useMemo<AppStoreValue>(
    () => ({
      status: state.status,
      snapshot: state.snapshot,
      error: state.error,
      pending: state.pending,
      commands: { run, startWorkspace, reload, undo, undoAvailable: state.undoTarget !== null },
    }),
    [state, run, startWorkspace, reload, undo],
  )

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}
