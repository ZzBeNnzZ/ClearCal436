import type { AppSnapshot } from '../../core/model/types'

export type WorkspaceSeed = 'empty' | 'demo' | 'example'

/**
 * Async persistence contract (SPEC §8.1). Adapters: Memory (tests), LocalStorage (now), Supabase (future).
 * Errors are RepositoryError subclasses from ./errors.
 */
export interface CalendarRepository {
  /** Resolves null when nothing has been saved yet. */
  load(): Promise<AppSnapshot | null>
  /** Validates and saves `next` as revision `expectedRevision + 1`. Rejects RevisionConflictError if the stored revision differs. */
  commit(next: AppSnapshot, expectedRevision: number): Promise<AppSnapshot>
  exportBackup(): Promise<string>
  importBackup(json: string): Promise<AppSnapshot>
  reset(seed: WorkspaceSeed): Promise<AppSnapshot>
  /** Called when the stored state changes outside this instance (e.g. another tab). Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void
}
