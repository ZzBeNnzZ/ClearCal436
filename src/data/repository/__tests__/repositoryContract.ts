import { buildDemoSnapshot } from '../../fixtures/demoSchedule'
import type { CalendarRepository } from '../CalendarRepository'
import { CorruptSnapshotError, RevisionConflictError } from '../errors'
import type { AppSnapshot } from '../../../core/model/types'

const withoutRevision = (s: AppSnapshot) => ({ ...s, revision: 0 })

/** Shared behavior every CalendarRepository adapter must pass (SPEC §8.1, AT-21). */
export function runRepositoryContract(name: string, makeRepo: () => CalendarRepository): void {
  describe(`AT-21 repository contract: ${name}`, () => {
    let repo: CalendarRepository
    beforeEach(() => {
      repo = makeRepo()
    })

    it('loads null when nothing has been saved', async () => {
      await expect(repo.load()).resolves.toBeNull()
    })

    it('resets to an empty workspace at revision 0', async () => {
      const empty = await repo.reset('empty')
      expect(empty.revision).toBe(0)
      expect(empty.calendars).toHaveLength(0)
      await expect(repo.load()).resolves.toEqual(empty)
    })

    it('commits the next snapshot and increments the revision', async () => {
      const start = await repo.reset('empty')
      const next = { ...start, preferences: { ...start.preferences, density: 'detailed' as const } }
      const saved = await repo.commit(next, 0)
      expect(saved.revision).toBe(1)
      expect((await repo.load())?.revision).toBe(1)
      expect((await repo.load())?.preferences.density).toBe('detailed')
    })

    it('rejects a commit based on a stale revision and keeps stored data', async () => {
      const start = await repo.reset('empty')
      await repo.commit(start, 0)
      await expect(repo.commit(start, 0)).rejects.toBeInstanceOf(RevisionConflictError)
      expect((await repo.load())?.revision).toBe(1)
    })

    it('rejects an invalid snapshot without writing it', async () => {
      const start = await repo.reset('empty')
      const invalid = { ...start, calendars: [{ id: 'c', name: 'X', categoryId: 'missing', source: 'local' as const }] }
      await expect(repo.commit(invalid, 0)).rejects.toThrow()
      expect(await repo.load()).toEqual(start)
    })

    it('round-trips a backup through export and import', async () => {
      const demo = await repo.reset('demo')
      const backup = await repo.exportBackup()
      await repo.reset('empty')
      const restored = await repo.importBackup(backup)
      expect(withoutRevision(restored)).toEqual(withoutRevision(demo))
      expect(withoutRevision((await repo.load()) as AppSnapshot)).toEqual(withoutRevision(demo))
    })

    it('rejects malformed backup JSON and leaves data unchanged', async () => {
      const before = await repo.reset('demo')
      await expect(repo.importBackup('{bad')).rejects.toBeInstanceOf(CorruptSnapshotError)
      expect(await repo.load()).toEqual(before)
    })

    it('rejects a backup with broken references', async () => {
      await repo.reset('empty')
      const broken = { ...buildDemoSnapshot(), calendars: [] }
      await expect(repo.importBackup(JSON.stringify(broken))).rejects.toBeInstanceOf(CorruptSnapshotError)
    })

    it('produces equivalent demo workspaces on repeated resets', async () => {
      const first = await repo.reset('demo')
      const second = await repo.reset('demo')
      expect(withoutRevision(second)).toEqual(withoutRevision(first))
      expect(second.revision).toBeGreaterThan(first.revision)
    })
  })
}
