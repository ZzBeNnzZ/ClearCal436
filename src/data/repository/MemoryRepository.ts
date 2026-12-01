import type { AppSnapshot } from '../../core/model/types'
import type { CalendarRepository, WorkspaceSeed } from './CalendarRepository'
import { RepositoryError, RevisionConflictError } from './errors'
import { attempt } from './attempt'
import { buildSeed, decodeSnapshot, encodeSnapshot, validateForWrite } from './snapshotCodec'

/** In-memory adapter for tests and the "continue without saving" fallback. */
export class MemoryRepository implements CalendarRepository {
  private stored: AppSnapshot | null
  private readonly timeZone: string

  constructor(deps: { timeZone: string; initial?: AppSnapshot }) {
    this.timeZone = deps.timeZone
    this.stored = deps.initial ? structuredClone(deps.initial) : null
  }

  load(): Promise<AppSnapshot | null> {
    return Promise.resolve(this.stored ? structuredClone(this.stored) : null)
  }

  commit(next: AppSnapshot, expectedRevision: number): Promise<AppSnapshot> {
    return attempt(() => {
      const actual = this.stored?.revision ?? -1
      if (actual !== expectedRevision) throw new RevisionConflictError(expectedRevision, actual)
      const saved = validateForWrite({ ...next, revision: expectedRevision + 1 })
      this.stored = structuredClone(saved)
      return structuredClone(saved)
    })
  }

  exportBackup(): Promise<string> {
    return attempt(() => {
      if (!this.stored) throw new RepositoryError('empty', 'There is no calendar data to export yet.')
      return encodeSnapshot(this.stored)
    })
  }

  importBackup(json: string): Promise<AppSnapshot> {
    return attempt(() => this.replace(decodeSnapshot(json)))
  }

  reset(seed: WorkspaceSeed): Promise<AppSnapshot> {
    return Promise.resolve(this.replace(buildSeed(seed, this.timeZone)))
  }

  /** Memory data never changes from outside this instance. */
  subscribe(_listener: () => void): () => void {
    return () => undefined
  }

  /** Replace everything, bumping the revision so stale writers are rejected. */
  private replace(snapshot: AppSnapshot): AppSnapshot {
    const revision = this.stored ? this.stored.revision + 1 : 0
    this.stored = { ...structuredClone(snapshot), revision }
    return structuredClone(this.stored)
  }
}
