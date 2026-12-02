import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { clock } from '../../../test/builders'
import { demoRepository, renderApp } from '../../../test/render'
import { handleSchedulerRequest, type Scheduler, type SchedulerOutput } from '../../scheduling'

const MON_6AM = clock('2026-11-30', '06:00')
const inProcess: Scheduler = {
  start(input) {
    const promise = new Promise<SchedulerOutput>((resolve) => { setTimeout(() => { resolve(handleSchedulerRequest(input)) }, 0) })
    return { promise, cancel: () => undefined }
  },
}
const dataTransfer = () => {
  const data = new Map<string, string>()
  return { setData: (k: string, v: string) => data.set(k, v), getData: (k: string) => data.get(k) ?? '', effectAllowed: 'all', dropEffect: 'none' }
}

describe('Generate schedules on Today and Calendar (same button, dialog and engine as Tasks)', () => {
  for (const route of ['/today', '/calendar/month?date=2026-11-30', '/calendar/week?date=2026-11-30', '/calendar/agenda?date=2026-11-30']) {
    it(`is in the page heading row on ${route}`, async () => {
      renderApp({ repository: await demoRepository(), route, now: MON_6AM, scheduler: inProcess })
      const button = await screen.findByRole('button', { name: 'Generate schedules' })
      expect(button).toBeEnabled()
      const heading = screen.getByRole('heading', { level: 1 })
      expect(heading.closest('.justify-between')).toContainElement(button)
    })
  }

  it('applies a schedule from the Week view and stays on the same week and view, with Undo', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/calendar/week?date=2026-11-30', now: MON_6AM, scheduler: inProcess })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    const weekLabel = screen.getByRole('heading', { level: 2, name: /Monday, November 30/ })
    await user.click(screen.getByRole('button', { name: 'Generate schedules' }))
    const dialog = screen.getByRole('dialog', { name: 'Generate schedules' })
    await user.click(within(dialog).getByRole('button', { name: 'Generate schedules' }))
    await user.click(await within(dialog).findByRole('button', { name: 'Preview option 1' }))
    await user.click(within(dialog).getByRole('button', { name: 'Apply schedule' }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument() })
    expect(await screen.findByText(/Schedule applied:/)).toBeVisible()
    expect(screen.getByRole('radio', { name: 'Week' })).toBeChecked()
    expect(weekLabel).toBeInTheDocument()
    expect((await repository.load())?.taskBlocks.length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => { expect((await repository.load())?.taskBlocks).toEqual([]) })
  })
})

describe('Week and Agenda drag and drop (shared with Today)', () => {
  it('moves one occurrence to another day of the week with the same length, and Undo restores it', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/calendar/week?date=2026-11-30', now: MON_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    const monday = screen.getByRole('region', { name: 'Monday, November 30' })
    const source = within(monday).getByRole('button', { name: /Club Meeting/ }).closest('li[draggable]') as HTMLElement
    expect(source).toHaveAttribute('draggable', 'true')
    const dt = dataTransfer()
    fireEvent.dragStart(source, { dataTransfer: dt })
    expect(source).toHaveAttribute('data-dragging')
    const tuesday = screen.getByRole('region', { name: 'Tuesday, December 1' })
    const target = within(tuesday).getAllByText(/ – /, { selector: '[data-drop-target]' })[0] as HTMLElement
    const preview = target.textContent
    expect(preview).toMatch(/^\d{1,2}:\d{2}( AM| PM)? – \d{1,2}:\d{2} (AM|PM)$/)
    fireEvent.dragOver(target, { dataTransfer: dt })
    expect(target).toHaveTextContent(`Drop: ${preview}`)
    fireEvent.drop(target, { dataTransfer: dt })
    fireEvent.dragEnd(source, { dataTransfer: dt })
    expect(await screen.findByText(new RegExp(`^Moved Club Meeting to ${preview.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))).toBeVisible()
    const saved = await repository.load()
    expect(saved?.recurrenceExceptions).toHaveLength(1)
    // Only that occurrence moved: the series is unchanged.
    expect(saved?.fixedEvents.find((e) => e.id === 'demo-evt-club')?.recurrence).toEqual({ frequency: 'weekly', interval: 1, weekdays: [1] })
    const moved = within(screen.getByRole('region', { name: 'Tuesday, December 1' })).getByRole('button', { name: /Club Meeting/ })
    expect(moved).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => { expect((await repository.load())?.recurrenceExceptions).toEqual([]) })
  })

  it('refuses a drop outside the targets in Agenda, with a reason', async () => {
    const repository = await demoRepository()
    renderApp({ repository, route: '/calendar/agenda?date=2026-11-30', now: MON_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    const before = await repository.load()
    const monday = screen.getByRole('region', { name: 'Monday, November 30' })
    const source = within(monday).getByRole('button', { name: /Job/ }).closest('li[draggable]') as HTMLElement
    const other = within(monday).getByRole('button', { name: /Club Meeting/ }).closest('li') as HTMLElement
    const dt = dataTransfer()
    fireEvent.dragStart(source, { dataTransfer: dt })
    expect(screen.getAllByRole('list', { name: /^Drop targets on / }).length).toBeGreaterThan(0)
    fireEvent.dragOver(other, { dataTransfer: dt })
    fireEvent.drop(other, { dataTransfer: dt })
    expect(await screen.findByText(/^Can't move here: drop it on one of the highlighted free times\./)).toHaveAttribute('role', 'alert')
    expect(await repository.load()).toEqual(before)
  })

  it('Month cards are not draggable (out of scope)', async () => {
    renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-11-30', now: MON_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    expect(document.querySelector('main [draggable="true"]')).toBeNull()
  })
})
