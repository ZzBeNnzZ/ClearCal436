import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { selectCategoryById } from '../selectors'
import { DARK_COLORS } from '../../core/appearance/palettes'
import { resetCustomPalette, setAppearance, setCustomBase, setCustomColor, setHighContrast } from '../../core/services/appearance'
import { deleteEvent } from '../../core/services/events'
import { MemoryRepository } from '../../data/repository/MemoryRepository'
import { AppStoreProvider } from '../AppStore'
import { useAppStore } from '../hooks'

const displayOnly = { undoable: false }
async function ready() {
  const repository = new MemoryRepository({ timeZone: 'America/Chicago', today: () => '2026-11-30' })
  await repository.reset('demo')
  const wrapper = ({ children }: { children: ReactNode }) => <AppStoreProvider repository={repository}>{children}</AppStoreProvider>
  const view = renderHook(() => useAppStore(), { wrapper })
  await waitFor(() => { expect(view.result.current.status).toBe('ready') })
  return { repository, ...view }
}

describe('FR-019 FR-022 appearance is display-only', () => {
  it('Undo of an earlier change still works after appearance changes, and keeps the appearance', async () => {
    const { result, repository } = await ready()
    let revision = -1
    await act(async () => {
      const r = await result.current.commands.run(deleteEvent('demo-evt-club', 'series', null))
      if (r.ok) revision = r.value.revision
    })
    expect(result.current.snapshot?.fixedEvents.some((e) => e.id === 'demo-evt-club')).toBe(false)
    for (const command of [setAppearance('custom'), setCustomBase('dark'), setCustomColor('cat-class', '#FFAA00'), setHighContrast(true)]) {
      await act(async () => { await result.current.commands.run(command, displayOnly) })
    }
    expect(result.current.commands.undoAvailable).toBe(true)
    await act(async () => {
      expect((await result.current.commands.undo(revision)).ok).toBe(true)
    })
    const restored = result.current.snapshot
    expect(restored?.fixedEvents.some((e) => e.id === 'demo-evt-club')).toBe(true)
    expect(restored?.preferences).toMatchObject({ appearance: 'custom', highContrast: true, customPalette: { base: 'dark', colors: { 'cat-class': '#FFAA00' } } })
    expect((await repository.load())?.preferences).toMatchObject({ appearance: 'custom', highContrast: true })
  })

  it('does not become the undo target, and a reset palette is saved too', async () => {
    const { result, repository } = await ready()
    await act(async () => { await result.current.commands.run(setAppearance('dark'), displayOnly) })
    await act(async () => { await result.current.commands.run(resetCustomPalette(), displayOnly) })
    expect(result.current.commands.undoAvailable).toBe(false)
    expect((await repository.load())?.preferences.appearance).toBe('dark')
  })

  it('category colors seen by views follow the appearance without changing stored categories', async () => {
    const { result } = await ready()
    const stored = result.current.snapshot?.categories.map((c) => c.color)
    await act(async () => { await result.current.commands.run(setAppearance('dark'), displayOnly) })
    const snapshot = result.current.snapshot
    if (!snapshot) throw new Error('expected data')
    expect(selectCategoryById(snapshot, 'cat-class')?.color).toBe(DARK_COLORS['cat-class'])
    expect(snapshot.categories.map((c) => c.color)).toEqual(stored)
  })
})
