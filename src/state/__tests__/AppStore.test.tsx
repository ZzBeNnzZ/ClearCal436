import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createCalendar, deleteCalendar, setAllCalendarsVisible, setCalendarVisible } from '../../core/services/calendars'
import { deleteEvent } from '../../core/services/events'
import { setCalendarsExpanded, setDensity, setViewOptionsExpanded } from '../../core/services/preferences'
import type { CalendarRepository } from '../../data/repository/CalendarRepository'
import { MemoryRepository } from '../../data/repository/MemoryRepository'
import { CorruptSnapshotError, RevisionConflictError } from '../../data/repository/errors'
import { AppStoreProvider } from '../AppStore'
import { useAppStore } from '../hooks'

const zone = 'America/Chicago'

function setup(repository: CalendarRepository) {
  const wrapper = ({ children }: { children: ReactNode }) => <AppStoreProvider repository={repository}>{children}</AppStoreProvider>
  return renderHook(() => useAppStore(), { wrapper })
}

describe('app store', () => {
  it('asks for setup when nothing is saved, then loads the sample week', async () => {
    const { result } = setup(new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' }))
    await waitFor(() => {
      expect(result.current.status).toBe('needs-setup')
    })
    await act(() => result.current.commands.startWorkspace('demo'))
    expect(result.current.status).toBe('ready')
    expect(result.current.snapshot?.calendars).toHaveLength(6)
  })

  it('commits a command through the repository and increments the revision', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('empty')
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    let outcome: Awaited<ReturnType<typeof result.current.commands.run>> | undefined
    await act(async () => {
      outcome = await result.current.commands.run(setDensity('balanced'))
    })
    expect(outcome?.ok).toBe(true)
    expect(result.current.snapshot?.revision).toBe(1)
    expect((await repository.load())?.preferences.density).toBe('balanced')
  })

  it('keeps the previous state when another tab saved first', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('empty')
    repository.commit = () => Promise.reject(new RevisionConflictError(0, 4))
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    let outcome: Awaited<ReturnType<typeof result.current.commands.run>> | undefined
    await act(async () => {
      outcome = await result.current.commands.run(setDensity('detailed'))
    })
    expect(outcome?.ok).toBe(false)
    expect(result.current.status).toBe('ready')
    expect(result.current.snapshot?.preferences.density).toBe('minimal')
    expect(result.current.snapshot?.revision).toBe(0)
  })

  it('undoes the last change through a new commit', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('empty')
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    await act(() => result.current.commands.run(setDensity('detailed')))
    expect(result.current.commands.undoAvailable).toBe(true)
    await act(() => result.current.commands.undo())
    expect(result.current.snapshot?.preferences.density).toBe('minimal')
    expect(result.current.snapshot?.revision).toBe(2)
    expect(result.current.commands.undoAvailable).toBe(false)
  })

  it('AT-09 rejects a task toast undo after a later change', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('demo')
    const { result } = setup(repository)
    await waitFor(() => { expect(result.current.status).toBe('ready') })
    await act(() => result.current.commands.run(setDensity('balanced')))
    await act(() => result.current.commands.run(setDensity('detailed')))
    await act(async () => { expect((await result.current.commands.undo(1)).ok).toBe(false) })
    expect(result.current.snapshot?.preferences.density).toBe('detailed')
  })

  it('reports corrupt saved data as an error state', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    repository.load = () => Promise.reject(new CorruptSnapshotError('{bad', []))
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('error')
    })
    expect(result.current.error?.code).toBe('corrupt')
  })

  it('reloads when another tab changes the saved data', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('empty')
    let notify: () => void = () => undefined
    repository.subscribe = (listener) => {
      notify = listener
      return () => undefined
    }
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    const current = await repository.load()
    if (!current) throw new Error('expected data')
    await repository.commit({ ...current, preferences: { ...current.preferences, density: 'detailed' } }, 0)
    act(() => {
      notify()
    })
    await waitFor(() => {
      expect(result.current.snapshot?.preferences.density).toBe('detailed')
    })
  })
})

describe('undo with display-only commits (FR-019, FR-022)', () => {
  async function ready() {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('demo')
    const view = setup(repository)
    await waitFor(() => {
      expect(view.result.current.status).toBe('ready')
    })
    return { repository, ...view }
  }
  const hasEvent = (snapshot: { fixedEvents: { id: string }[] } | null | undefined, id: string) => snapshot?.fixedEvents.some((e) => e.id === id) ?? false
  const displayOnly = { undoable: false }

  async function deleteClub(result: ReturnType<typeof setup>['result']) {
    let revision = -1
    await act(async () => {
      const outcome = await result.current.commands.run(deleteEvent('demo-evt-club', 'series', null))
      if (outcome.ok) revision = outcome.value.revision
    })
    return revision
  }

  it('keeps Undo working for the last delete after a display-only commit', async () => {
    const { result } = await ready()
    const deleted = await deleteClub(result)
    await act(() => result.current.commands.run(setViewOptionsExpanded(false), displayOnly))
    expect(result.current.snapshot?.revision).toBe(deleted + 1)
    expect(result.current.commands.undoAvailable).toBe(true)
    let outcome: Awaited<ReturnType<typeof result.current.commands.undo>> | undefined
    await act(async () => {
      outcome = await result.current.commands.undo(deleted)
    })
    expect(outcome?.ok).toBe(true)
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(true)
    // The panel stays collapsed: undo restores data, not the display preference.
    expect(result.current.snapshot?.preferences.viewOptionsExpanded).toBe(false)
    expect(result.current.commands.undoAvailable).toBe(false)
  })

  it('also works through the revision-less undo()', async () => {
    const { result } = await ready()
    await deleteClub(result)
    await act(() => result.current.commands.run(setDensity('detailed'), displayOnly))
    await act(() => result.current.commands.undo())
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(true)
    expect(result.current.snapshot?.preferences.density).toBe('detailed')
  })

  it('survives many consecutive display-only commits and keeps the latest display values', async () => {
    const { result, repository } = await ready()
    const deleted = await deleteClub(result)
    await act(() => result.current.commands.run(setDensity('balanced'), displayOnly))
    await act(() => result.current.commands.run(setViewOptionsExpanded(false), displayOnly))
    await act(() => result.current.commands.run(setDensity('detailed'), displayOnly))
    await act(() => result.current.commands.run(setViewOptionsExpanded(true), displayOnly))
    await act(() => result.current.commands.run(setDensity('minimal'), displayOnly))
    expect(result.current.snapshot?.revision).toBe(deleted + 5)
    await act(() => result.current.commands.undo(deleted))
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(true)
    expect(result.current.snapshot?.preferences).toMatchObject({ density: 'minimal', viewOptionsExpanded: true })
    expect(hasEvent(await repository.load(), 'demo-evt-club')).toBe(true)
  })

  it('does not let a display-only commit become the undo target', async () => {
    const { result } = await ready()
    await act(() => result.current.commands.run(setDensity('detailed'), displayOnly))
    expect(result.current.commands.undoAvailable).toBe(false)
    await act(async () => {
      expect((await result.current.commands.undo()).ok).toBe(false)
    })
    expect(result.current.snapshot?.preferences.density).toBe('detailed')
  })

  it('treats a flagged command that changes anything else as a normal undoable change', async () => {
    const { result } = await ready()
    let revision = -1
    await act(async () => {
      const outcome = await result.current.commands.run(deleteEvent('demo-evt-club', 'series', null), displayOnly)
      if (outcome.ok) revision = outcome.value.revision
    })
    expect(result.current.commands.undoAvailable).toBe(true)
    await act(() => result.current.commands.undo(revision))
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(true)
  })

  it('refuses a stale undo callback and never restores an unrelated change', async () => {
    const { result } = await ready()
    const first = await deleteClub(result)
    let second = -1
    await act(async () => {
      const outcome = await result.current.commands.run(deleteEvent('demo-evt-job', 'series', null))
      if (outcome.ok) second = outcome.value.revision
    })
    await act(() => result.current.commands.run(setDensity('balanced'), displayOnly))
    await act(async () => {
      const outcome = await result.current.commands.undo(first)
      expect(outcome.ok).toBe(false)
    })
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(false)
    expect(hasEvent(result.current.snapshot, 'demo-evt-job')).toBe(false)
    await act(async () => {
      expect((await result.current.commands.undo(second)).ok).toBe(true)
    })
    expect(hasEvent(result.current.snapshot, 'demo-evt-job')).toBe(true)
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(false)
  })

  it('invalidates an older undo after a newer undoable change even when display-only commits came between', async () => {
    const { result } = await ready()
    const deleted = await deleteClub(result)
    await act(() => result.current.commands.run(setViewOptionsExpanded(false), displayOnly))
    await act(() => result.current.commands.run(setDensity('detailed')))
    await act(async () => {
      expect((await result.current.commands.undo(deleted)).ok).toBe(false)
    })
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(false)
  })

  it('refuses undo after another tab reloaded newer data and does not write the stale snapshot', async () => {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('demo')
    let notify: () => void = () => undefined
    repository.subscribe = (listener) => {
      notify = listener
      return () => undefined
    }
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('ready')
    })
    const deleted = await deleteClub(result)
    await act(() => result.current.commands.run(setViewOptionsExpanded(false), displayOnly))
    // Another tab saves a newer change, then this tab is told to reload.
    const latest = await repository.load()
    if (!latest) throw new Error('expected data')
    await repository.commit({ ...latest, preferences: { ...latest.preferences, density: 'detailed' } }, latest.revision)
    act(() => {
      notify()
    })
    await waitFor(() => {
      expect(result.current.snapshot?.preferences.density).toBe('detailed')
    })
    expect(result.current.commands.undoAvailable).toBe(false)
    const before = await repository.load()
    await act(async () => {
      expect((await result.current.commands.undo(deleted)).ok).toBe(false)
      expect((await result.current.commands.undo()).ok).toBe(false)
    })
    expect(await repository.load()).toEqual(before)
    expect(hasEvent(result.current.snapshot, 'demo-evt-club')).toBe(false)
  })
})

describe('undo with calendar visibility changes (FR-004, FR-022)', () => {
  const displayOnly = { undoable: false }
  async function ready() {
    const repository = new MemoryRepository({ timeZone: zone, today: () => '2026-11-30' })
    await repository.reset('demo')
    const view = setup(repository)
    await waitFor(() => {
      expect(view.result.current.status).toBe('ready')
    })
    return { repository, ...view }
  }
  type Store = Awaited<ReturnType<typeof ready>>['result']
  const visible = (result: Store) => result.current.snapshot?.preferences.visibleCalendarIds ?? []
  async function deletePersonal(result: Store) {
    let revision = -1
    await act(async () => {
      const outcome = await result.current.commands.run(deleteCalendar('demo-cal-personal', { kind: 'delete-items' }))
      if (outcome.ok) revision = outcome.value.revision
    })
    return revision
  }

  it('does not touch the undo target or revision check when visibility changes, but still counts a revision', async () => {
    const { result } = await ready()
    const deleted = await deletePersonal(result)
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-work', false), displayOnly))
    await act(() => result.current.commands.run(setCalendarsExpanded(false), displayOnly))
    expect(result.current.snapshot?.revision).toBe(deleted + 2)
    expect(result.current.commands.undoAvailable).toBe(true)
    await act(async () => {
      expect((await result.current.commands.undo(deleted)).ok).toBe(true)
    })
    expect(result.current.snapshot?.calendars.some((c) => c.id === 'demo-cal-personal')).toBe(true)
  })

  it('restores a deleted calendar with its previous visibility and keeps later changes to other calendars', async () => {
    const { result } = await ready()
    const deleted = await deletePersonal(result)
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-work', false), displayOnly))
    await act(async () => {
      expect((await result.current.commands.undo(deleted)).ok).toBe(true)
    })
    expect(visible(result)).toContain('demo-cal-personal')
    expect(visible(result)).not.toContain('demo-cal-work')
    expect(visible(result)).toContain('demo-cal-class')
    expect(result.current.snapshot?.preferences.calendarsExpanded).toBe(true)
  })

  it('restores a deleted calendar as visible even after Deselect all, which only affected calendars that existed then', async () => {
    const { result } = await ready()
    const deleted = await deletePersonal(result)
    await act(() => result.current.commands.run(setAllCalendarsVisible(false), displayOnly))
    expect(visible(result)).toEqual([])
    await act(() => result.current.commands.undo(deleted))
    expect(visible(result)).toEqual(['demo-cal-personal'])
  })

  it('merges many consecutive visibility toggles, with the latest value per calendar winning', async () => {
    const { result } = await ready()
    const deleted = await deletePersonal(result)
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-work', false), displayOnly))
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-class', false), displayOnly))
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-work', true), displayOnly))
    await act(() => result.current.commands.run(setDensity('detailed'), displayOnly))
    await act(() => result.current.commands.undo(deleted))
    expect(visible(result)).toContain('demo-cal-work')
    expect(visible(result)).not.toContain('demo-cal-class')
    expect(result.current.snapshot?.preferences.density).toBe('detailed')
  })

  it('ignores overrides for a calendar that Undo removes (undoing a calendar creation)', async () => {
    const { result } = await ready()
    let created = -1
    await act(async () => {
      const outcome = await result.current.commands.run(createCalendar('Lab', 'cat-class', 'cal-lab'))
      if (outcome.ok) created = outcome.value.revision
    })
    await act(() => result.current.commands.run(setCalendarVisible('cal-lab', false), displayOnly))
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-work', false), displayOnly))
    await act(async () => {
      expect((await result.current.commands.undo(created)).ok).toBe(true)
    })
    expect(result.current.snapshot?.calendars.some((c) => c.id === 'cal-lab')).toBe(false)
    expect(visible(result)).not.toContain('cal-lab')
    expect(visible(result)).not.toContain('demo-cal-work')
  })

  it('refuses an older Undo after a newer calendar change, even with visibility changes in between', async () => {
    const { result } = await ready()
    const deleted = await deletePersonal(result)
    await act(() => result.current.commands.run(setCalendarVisible('demo-cal-work', false), displayOnly))
    await act(() => result.current.commands.run(createCalendar('Lab', 'cat-class', 'cal-lab')))
    await act(async () => {
      expect((await result.current.commands.undo(deleted)).ok).toBe(false)
    })
    expect(result.current.snapshot?.calendars.some((c) => c.id === 'demo-cal-personal')).toBe(false)
  })

  it('keeps data and visibility untouched by a collapse, which is display-only and does not replace the undo target', async () => {
    const { result, repository } = await ready()
    const before = await repository.load()
    await act(() => result.current.commands.run(setCalendarsExpanded(false), displayOnly))
    const after = await repository.load()
    expect(after?.revision).toBe((before?.revision ?? 0) + 1)
    expect(after?.preferences.visibleCalendarIds).toEqual(before?.preferences.visibleCalendarIds)
    expect(result.current.commands.undoAvailable).toBe(false)
  })
})
