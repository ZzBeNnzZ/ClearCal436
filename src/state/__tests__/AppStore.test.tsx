import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { setDensity } from '../../core/services/preferences'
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
    const { result } = setup(new MemoryRepository({ timeZone: zone }))
    await waitFor(() => {
      expect(result.current.status).toBe('needs-setup')
    })
    await act(() => result.current.commands.startWorkspace('demo'))
    expect(result.current.status).toBe('ready')
    expect(result.current.snapshot?.calendars).toHaveLength(6)
  })

  it('commits a command through the repository and increments the revision', async () => {
    const repository = new MemoryRepository({ timeZone: zone })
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
    const repository = new MemoryRepository({ timeZone: zone })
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
    const repository = new MemoryRepository({ timeZone: zone })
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
    const repository = new MemoryRepository({ timeZone: zone })
    await repository.reset('demo')
    const { result } = setup(repository)
    await waitFor(() => { expect(result.current.status).toBe('ready') })
    await act(() => result.current.commands.run(setDensity('balanced')))
    await act(() => result.current.commands.run(setDensity('detailed')))
    await act(async () => { expect((await result.current.commands.undo(1)).ok).toBe(false) })
    expect(result.current.snapshot?.preferences.density).toBe('detailed')
  })

  it('reports corrupt saved data as an error state', async () => {
    const repository = new MemoryRepository({ timeZone: zone })
    repository.load = () => Promise.reject(new CorruptSnapshotError('{bad', []))
    const { result } = setup(repository)
    await waitFor(() => {
      expect(result.current.status).toBe('error')
    })
    expect(result.current.error?.code).toBe('corrupt')
  })

  it('reloads when another tab changes the saved data', async () => {
    const repository = new MemoryRepository({ timeZone: zone })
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
