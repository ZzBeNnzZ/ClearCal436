import { screen, waitFor, within } from '@testing-library/react'
import type { AppSnapshot, FixedEvent } from '../../../core/model/types'
import { instantFromLocal } from '../../../core/time/dates'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { must } from '../../../test/must'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'

const iso = (date: string, time: string) => instantFromLocal(date, time, TEST_ZONE)
const STUDY = 'Study for a test'

async function openFindTimes(user: ReturnType<typeof renderApp>['user'], title = STUDY) {
  const row = await screen.findByRole('listitem', { name: title })
  const button = within(row).getByRole('button', { name: 'Find times' })
  button.focus()
  await user.keyboard('{Enter}')
  return { row, button, dialog: within(screen.getByRole('dialog', { name: `Suggested times for ${title}` })) }
}

function advising(date: string, start: string, end: string): FixedEvent {
  return {
    id: 'advising', type: 'fixed', calendarId: 'demo-cal-meetings', categoryId: 'cat-meetings', title: 'Advising', priority: 'unlisted',
    tags: [], createdAt: iso(date, '00:00'), updatedAt: iso(date, '00:00'), busy: true,
    span: { allDay: false, start: iso(date, start), end: iso(date, end), timeZone: TEST_ZONE },
  }
}

describe('AT-12/13/14 preview', () => {
  it('shows three labelled suggestions and writes nothing until confirmed', async () => {
    const repository = await demoRepository()
    const before = must(await repository.load()).revision
    const { user } = renderApp({ repository, route: '/tasks' })
    const { dialog } = await openFindTimes(user)
    expect(dialog.getByText('Suggestions only. Nothing is added until you confirm.')).toBeVisible()
    expect(dialog.getByText('Needs 3 hours · due Friday, Dec 4, 10:00 AM')).toBeVisible()
    const group = dialog.getByRole('group', { name: 'Choose a plan' })
    expect(within(group).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      'Suggestion 1: Wednesday, Dec 2, 11:00 AM – 2:00 PM',
      'Suggestion 2: Thursday, Dec 3, 7:00 – 10:00 AM',
      'Suggestion 3: Wednesday, Dec 2, 2:00 – 5:00 PM',
    ])
    const first = dialog.getByRole('radio', { name: /Suggestion 1/ })
    expect(first).toBeChecked()
    expect(first).toHaveAccessibleDescription(/One 3-hour block on Wednesday, Dec 2, 11:00 AM – 2:00 PM/)
    expect(must(await repository.load()).revision).toBe(before)
  })

  it('chooses a plan with the keyboard, adds it, and undoes it', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/tasks' })
    const { dialog } = await openFindTimes(user)
    dialog.getByRole('radio', { name: /Suggestion 1/ }).focus()
    await user.keyboard('{ArrowDown}')
    expect(dialog.getByRole('radio', { name: /Suggestion 2/ })).toBeChecked()
    dialog.getByRole('button', { name: 'Add to calendar' }).focus()
    await user.keyboard('{Enter}')
    await waitFor(() => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument() })
    expect(must(await repository.load()).taskBlocks).toEqual([expect.objectContaining({ start: iso('2026-12-03', '07:00'), end: iso('2026-12-03', '10:00') })])
    // The task is now fully scheduled, so "Find times" is gone and focus lands on the page heading.
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('Added 1 block for Study for a test')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => { expect(must(await repository.load()).taskBlocks).toEqual([]) })
  })

  it('recovers from a stale plan with an alert and fresh suggestions, without writing', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/tasks' })
    const { dialog } = await openFindTimes(user)
    // Another tab saves a conflicting event while the preview is open.
    const current = must(await repository.load())
    await repository.commit({ ...current, fixedEvents: [...current.fixedEvents, advising('2026-12-02', '12:00', '13:00')] }, current.revision)
    await user.click(dialog.getByRole('button', { name: 'Add to calendar' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('Your calendar changed. The suggestions are updated.')
    expect(await dialog.findByRole('radio', { name: 'Suggestion 1: Wednesday, Dec 2, 1:00 – 4:00 PM' })).toHaveFocus()
    expect(must(await repository.load()).taskBlocks).toEqual([])
  })

  it('offers splitting when no single stretch fits, then shows the split plan', async () => {
    const s: AppSnapshot = buildDemoSnapshot()
    s.flexibleTasks = s.flexibleTasks.map((t) => (t.title === STUDY
      ? { ...t, durationMinutes: 120, deadline: iso('2026-12-02', '23:59'), preferredWindows: [{ daysOfWeek: [3], startTime: '07:00', endTime: '12:00' }, { daysOfWeek: [3], startTime: '14:00', endTime: '15:00' }] }
      : t))
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, initial: s })
    const { user } = renderApp({ repository, route: '/tasks' })
    const { dialog } = await openFindTimes(user)
    expect(dialog.getByText('There’s no single free stretch of 2 hours before Wednesday, Dec 2, 11:59 PM. Allow splitting to use shorter blocks.')).toBeVisible()
    const allow = dialog.getByRole('button', { name: 'Allow splitting' })
    allow.focus()
    await user.keyboard('{Enter}')
    const option = await dialog.findByRole('radio', { name: 'Suggestion 1: 2 blocks, 2 hours total' })
    expect(option).toHaveAccessibleDescription(/Wednesday, Dec 2, 11:00 AM – 12:00 PM; Wednesday, Dec 2, 2:00 – 3:00 PM/)
    expect(must(await repository.load()).flexibleTasks.find((t) => t.title === STUDY)?.allowSplit).toBe(true)
  })

  it('cancels without changes and returns focus to Find times', async () => {
    const repository = await demoRepository()
    const before = must(await repository.load())
    const { user } = renderApp({ repository, route: '/tasks' })
    const { button } = await openFindTimes(user)
    await user.keyboard('{Escape}')
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(button).toHaveFocus()
    expect(await repository.load()).toEqual(before)
  })

  it('shows more options and moves focus to the first new one', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/tasks' })
    const { dialog } = await openFindTimes(user)
    await user.click(dialog.getByRole('button', { name: 'Show more options' }))
    expect(dialog.getAllByRole('radio')).toHaveLength(6)
    expect(dialog.getByRole('radio', { name: /Suggestion 4/ })).toHaveFocus()
  })

  it('opens suggestions right after saving a task with “Save and find times”', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/tasks' })
    const row = await screen.findByRole('listitem', { name: 'Gym' })
    await user.click(within(row).getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Save and find times' }))
    expect(await screen.findByRole('dialog', { name: 'Suggested times for Gym' })).toBeVisible()
  })
})
