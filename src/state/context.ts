import { createContext } from 'react'
import type { ValidationIssue } from '../core/model/schemas'
import type { AppSnapshot } from '../core/model/types'
import type { SnapshotCommand } from '../core/services/command'
import type { Result } from '../core/services/result'
import type { WorkspaceSeed } from '../data/repository/CalendarRepository'
import type { RepositoryError } from '../data/repository/errors'
import type { StoreState } from './reducer'

// Re-exported so features can name these types without importing the data layer (SPEC §9.2 boundaries).
export type { WorkspaceSeed, RepositoryError }

export type CommandFailure = RepositoryError | ValidationIssue[]

export interface RunOptions {
  /**
   * Set `false` for commands that only change display preferences (density, panel state). They are saved but never
   * become the undo target and never invalidate an earlier Undo. Ignored if the command changes anything else.
   */
  undoable?: boolean
}

export interface StoreCommands {
  /** Apply a pure command, validate, and commit it through the repository. State is unchanged on failure. */
  run: (command: SnapshotCommand, options?: RunOptions) => Promise<Result<AppSnapshot, CommandFailure>>
  startWorkspace: (seed: WorkspaceSeed) => Promise<Result<AppSnapshot, RepositoryError>>
  reload: () => Promise<void>
  /**
   * Restore the snapshot before the last undoable command. With `expectedRevision` (the revision that command
   * returned) it is refused if any newer undoable change, or a reload, has happened since.
   */
  undo: (expectedRevision?: number) => Promise<Result<AppSnapshot, CommandFailure>>
  undoAvailable: boolean
}

export interface AppStoreValue extends Omit<StoreState, 'undoTarget' | 'undoRevision' | 'undoKeeps'> {
  commands: StoreCommands
}

export const AppStoreContext = createContext<AppStoreValue | null>(null)
