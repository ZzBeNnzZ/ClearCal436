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

export interface StoreCommands {
  /** Apply a pure command, validate, and commit it through the repository. State is unchanged on failure. */
  run: (command: SnapshotCommand) => Promise<Result<AppSnapshot, CommandFailure>>
  startWorkspace: (seed: WorkspaceSeed) => Promise<Result<AppSnapshot, RepositoryError>>
  reload: () => Promise<void>
  undo: (expectedRevision?: number) => Promise<Result<AppSnapshot, CommandFailure>>
  undoAvailable: boolean
}

export interface AppStoreValue extends Omit<StoreState, 'undoTarget'> {
  commands: StoreCommands
}

export const AppStoreContext = createContext<AppStoreValue | null>(null)
