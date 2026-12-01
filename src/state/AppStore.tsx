import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { AppSnapshot } from '../core/model/types'
import type { SnapshotCommand } from '../core/services/command'
import { err, ok, type Result } from '../core/services/result'
import type { CalendarRepository, WorkspaceSeed } from '../data/repository/CalendarRepository'
import { RepositoryError } from '../data/repository/errors'
import { AppStoreContext, type AppStoreValue, type CommandFailure } from './context'
import { initialStoreState, storeReducer } from './reducer'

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
    async (next: AppSnapshot, undoTarget: AppSnapshot | null): Promise<Result<AppSnapshot, CommandFailure>> => {
      const current = stateRef.current.snapshot
      if (!current) return err(new RepositoryError('empty', 'Your calendar is not loaded yet.'))
      dispatch({ type: 'pending' })
      try {
        const saved = await repository.commit(next, current.revision)
        dispatch({ type: 'committed', snapshot: saved, undoTarget })
        return ok(saved)
      } catch (error) {
        dispatch({ type: 'commitFailed' })
        return err(asRepositoryError(error))
      }
    },
    [repository],
  )

  const run = useCallback(
    async (command: SnapshotCommand) => {
      const current = stateRef.current.snapshot
      if (!current) return err(new RepositoryError('empty', 'Your calendar is not loaded yet.'))
      const next = command(current)
      if (!next.ok) return err(next.error)
      return commit(next.value, current)
    },
    [commit],
  )

  const undo = useCallback(async (expectedRevision?: number) => {
    if (expectedRevision !== undefined && stateRef.current.snapshot?.revision !== expectedRevision) {
      return err(new RepositoryError('conflict', 'A newer change has been saved. This action can no longer be undone.'))
    }
    const target = stateRef.current.undoTarget
    if (!target) return err(new RepositoryError('empty', 'There is nothing to undo.'))
    return commit(target, null)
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
