import { FakeStorage } from '../../../test/fakeStorage'
import { buildDemoSnapshot } from '../../fixtures/demoSchedule'
import { BACKUP_KEY, LocalStorageRepository, STATE_KEY } from '../LocalStorageRepository'
import { CorruptSnapshotError, QuotaExceededError, RevisionConflictError, StorageUnavailableError } from '../errors'
import { runRepositoryContract } from './repositoryContract'

const zone = 'America/Chicago'

runRepositoryContract('LocalStorageRepository', () => {
  const storage = new FakeStorage()
  return new LocalStorageRepository({ timeZone: zone, storage: () => storage, today: () => '2026-11-30' })
})

describe('AT-21 LocalStorageRepository failure handling', () => {
  let storage: FakeStorage
  let repo: LocalStorageRepository
  beforeEach(() => {
    storage = new FakeStorage()
    repo = new LocalStorageRepository({ timeZone: zone, storage: () => storage, today: () => '2026-11-30' })
  })

  it('uses the clearcal.state.v1 key', async () => {
    await repo.reset('empty')
    expect(STATE_KEY).toBe('clearcal.state.v1')
    expect(storage.getItem('clearcal.state.v1')).not.toBeNull()
  })

  it('reports unparseable saved data as corrupt and never overwrites it', async () => {
    storage.setItem(STATE_KEY, '{not json')
    const error: unknown = await repo.load().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(CorruptSnapshotError)
    expect((error as CorruptSnapshotError).raw).toBe('{not json')
    expect(storage.getItem(STATE_KEY)).toBe('{not json')
  })

  it('reports schema-invalid saved data as corrupt with issues', async () => {
    storage.setItem(STATE_KEY, JSON.stringify({ ...buildDemoSnapshot(), calendars: 'nope' }))
    const error: unknown = await repo.load().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(CorruptSnapshotError)
    expect((error as CorruptSnapshotError).issues.length).toBeGreaterThan(0)
  })

  it('reports data from a newer ClearCal version as corrupt without touching it', async () => {
    const future = JSON.stringify({ ...buildDemoSnapshot(), schemaVersion: 99 })
    storage.setItem(STATE_KEY, future)
    await expect(repo.load()).rejects.toBeInstanceOf(CorruptSnapshotError)
    expect(storage.getItem(STATE_KEY)).toBe(future)
  })

  it('maps a quota error to QuotaExceededError and keeps the previous snapshot', async () => {
    const start = await repo.reset('empty')
    storage.failWith.setItem = 'QuotaExceededError'
    await expect(repo.commit(start, 0)).rejects.toBeInstanceOf(QuotaExceededError)
    storage.failWith = {}
    await expect(repo.load()).resolves.toEqual(start)
  })

  it('maps blocked storage access to StorageUnavailableError', async () => {
    const blocked = new LocalStorageRepository({
      timeZone: zone,
      storage: () => {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    await expect(blocked.load()).rejects.toBeInstanceOf(StorageUnavailableError)
  })

  it('maps a throwing getItem to StorageUnavailableError', async () => {
    storage.failWith.getItem = 'SecurityError'
    await expect(repo.load()).rejects.toBeInstanceOf(StorageUnavailableError)
  })

  it('detects a newer revision written by another tab', async () => {
    const start = await repo.reset('empty')
    storage.setItem(STATE_KEY, JSON.stringify({ ...start, revision: 5 }))
    await expect(repo.commit(start, 1)).rejects.toBeInstanceOf(RevisionConflictError)
  })

  it('keeps the previous data in the backup key before a reset', async () => {
    await repo.reset('demo')
    const before = storage.getItem(STATE_KEY)
    await repo.reset('empty')
    expect(storage.getItem(BACKUP_KEY)).toBe(before)
  })

  it('notifies subscribers when another tab changes the saved state', () => {
    const target = new EventTarget()
    const watched = new LocalStorageRepository({ timeZone: zone, storage: () => storage, events: target })
    const listener = vi.fn()
    const unsubscribe = watched.subscribe(listener)
    target.dispatchEvent(Object.assign(new Event('storage'), { key: STATE_KEY }))
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'something-else' }))
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    target.dispatchEvent(Object.assign(new Event('storage'), { key: STATE_KEY }))
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
