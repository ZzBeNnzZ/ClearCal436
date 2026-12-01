import type { AppSnapshot, LocalDate } from '../../core/model/types'
import type { CalendarRepository, WorkspaceSeed } from './CalendarRepository'
import { QuotaExceededError, RepositoryError, RevisionConflictError, StorageUnavailableError } from './errors'
import { attempt } from './attempt'
import { buildSeed, decodeSnapshot, encodeSnapshot, systemToday, validateForWrite } from './snapshotCodec'

export const STATE_KEY = 'clearcal.state.v1'
export const BACKUP_KEY = 'clearcal.backup.v1'

interface LocalStorageDeps {
  timeZone: string
  /** Getter, because merely touching window.localStorage can throw SecurityError. */
  storage: () => Storage
  /** Source of cross-tab `storage` events. Defaults to window when available. */
  events?: EventTarget
  /** Anchor date for the example workspace. Defaults to the system date in `timeZone`. */
  today?: () => LocalDate
}

/**
 * Browser adapter (SPEC §8.1). Synchronous writes behind the async contract.
 * Each commit re-reads storage first so a newer revision from another tab is never overwritten.
 */
export class LocalStorageRepository implements CalendarRepository {
  private readonly deps: LocalStorageDeps

  constructor(deps: LocalStorageDeps) {
    this.deps = deps
  }

  load(): Promise<AppSnapshot | null> {
    return attempt(() => this.readCurrent())
  }

  commit(next: AppSnapshot, expectedRevision: number): Promise<AppSnapshot> {
    return attempt(() => {
      const actual = this.readCurrent()?.revision ?? -1
      if (actual !== expectedRevision) throw new RevisionConflictError(expectedRevision, actual)
      const saved = validateForWrite({ ...next, revision: expectedRevision + 1 })
      this.write(STATE_KEY, encodeSnapshot(saved))
      return saved
    })
  }

  exportBackup(): Promise<string> {
    return attempt(() => {
      const current = this.readCurrent()
      if (!current) throw new RepositoryError('empty', 'There is no calendar data to export yet.')
      return encodeSnapshot(current)
    })
  }

  importBackup(json: string): Promise<AppSnapshot> {
    return attempt(() => this.replace(decodeSnapshot(json)))
  }

  reset(seed: WorkspaceSeed): Promise<AppSnapshot> {
    return attempt(() => this.replace(buildSeed(seed, this.deps.timeZone, this.deps.today ?? systemToday(this.deps.timeZone))))
  }

  subscribe(listener: () => void): () => void {
    const target = this.deps.events ?? (typeof window === 'undefined' ? undefined : window)
    if (!target) return () => undefined
    const onStorage = (event: Event) => {
      if ((event as StorageEvent).key === STATE_KEY) listener()
    }
    target.addEventListener('storage', onStorage)
    return () => {
      target.removeEventListener('storage', onStorage)
    }
  }

  private storage(): Storage {
    try {
      return this.deps.storage()
    } catch (cause) {
      throw new StorageUnavailableError({ cause })
    }
  }

  private readRaw(key: string): string | null {
    const storage = this.storage()
    try {
      return storage.getItem(key)
    } catch (cause) {
      throw new StorageUnavailableError({ cause })
    }
  }

  private readCurrent(): AppSnapshot | null {
    const raw = this.readRaw(STATE_KEY)
    return raw === null ? null : decodeSnapshot(raw)
  }

  private write(key: string, value: string): void {
    const storage = this.storage()
    try {
      storage.setItem(key, value)
    } catch (cause) {
      if (isQuotaError(cause)) throw new QuotaExceededError({ cause })
      throw new StorageUnavailableError({ cause })
    }
  }

  /** Replace all data. The previous raw state is copied to BACKUP_KEY first (best effort). */
  private replace(snapshot: AppSnapshot): AppSnapshot {
    const previousRaw = this.readRaw(STATE_KEY)
    let previousRevision = -1
    if (previousRaw !== null) {
      try {
        previousRevision = decodeSnapshot(previousRaw).revision
      } catch {
        // Corrupt data is still preserved in the backup key below; the new state starts fresh.
      }
      try {
        this.write(BACKUP_KEY, previousRaw)
      } catch {
        // A failed backup must not block an explicit user reset or import.
      }
    }
    const saved = validateForWrite({ ...snapshot, revision: previousRevision + 1 })
    this.write(STATE_KEY, encodeSnapshot(saved))
    return saved
  }
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
}
