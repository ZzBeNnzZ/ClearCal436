import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { AppSnapshot, FixedEvent } from '../../../core/model/types'
import { instantFromLocal } from '../../../core/time/dates'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { must } from '../../../test/must'
import { renderApp, TEST_ZONE } from '../../../test/render'

const iso = (date: string, time: string) => instantFromLocal(date, time, TEST_ZONE)
const STUDY = 'Study for a test'

/** Study is confirmed Wed 11:00–2:00 PM, then "Advising" is added Wed 12:00–12:30 PM. */
function conflictedSnapshot(): AppSnapshot {
  const s = buildDemoSnapshot()
  s.taskBlocks.push({ id: 'b1', taskId: 'demo-task-study', start: iso('2026-12-02', '11:00'), end: iso('2026-12-02', '14:00') })
  const advising: FixedEvent = {
    id: 'advising', type: 'fixed', calendarId: 'demo-cal-meetings', categoryId: 'cat-meetings', title: 'Advising', priority: 'unlisted',
    tags: [], createdAt: iso('2026-12-01', '00:00'), updatedAt: iso('2026-12-01', '00:00'), busy: true,
    span: { allDay: false, start: iso('2026-12-02', '12:00'), end: iso('2026-12-02', '12:30'), timeZone: TEST_ZONE },
  }
  s.fixedEvents.push(advising)
  return s
}

describe('SPEC §4.3 / FR-013 conflict notices', () => {
  it('shows a Today banner and a named conflict on the block card, without moving anything', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, initial: conflictedSnapshot() })
    renderApp({ repository })
    const banner = await screen.findByRole('region', { name: 'Task blocks with conflicts: 1' })
    expect(banner).toHaveTextContent('Nothing was moved.')
    expect(within(banner).getByRole('link', { name: 'Review conflicts' })).toHaveAttribute('href', '/tasks?show=all')
    expect(screen.getByRole('button', { name: /Study for a test.*conflicts with Advising/ })).toBeVisible()
    expect(must(await repository.load()).taskBlocks).toHaveLength(1)
  })

  it('finds a new time for the conflicting block from the task row and clears the notice', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, initial: conflictedSnapshot() })
    const { user } = renderApp({ repository, route: '/tasks?show=all' })
    const row = await screen.findByRole('listitem', { name: STUDY })
    expect(within(row).getByText('Conflicts with Advising (12:00 – 12:30 PM)')).toBeVisible()
    const find = within(row).getByRole('button', { name: /^Find a new time/ })
    find.focus()
    await user.keyboard('{Enter}')
    const dialog = within(screen.getByRole('dialog', { name: `Suggested times for ${STUDY}` }))
    expect(dialog.getByText('Block of 3 hours · due Friday, Dec 4, 10:00 AM')).toBeVisible()
    expect(dialog.getByRole('radio', { name: 'Suggestion 1: Wednesday, Dec 2, 12:30 – 3:30 PM' })).toBeChecked()
    await user.click(dialog.getByRole('button', { name: 'Move to this time' }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument() })
    const blocks = must(await repository.load()).taskBlocks
    expect(blocks).toEqual([expect.objectContaining({ start: iso('2026-12-02', '12:30'), end: iso('2026-12-02', '15:30') })])
    expect(within(row).queryByText(/Conflicts with/)).not.toBeInTheDocument()
  })

  it('lists alternative times in the manual block dialog and fills the fields when one is chosen', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, initial: buildDemoSnapshot() })
    const { user } = renderApp({ repository, route: '/tasks' })
    const row = await screen.findByRole('listitem', { name: STUDY })
    await user.click(within(row).getByRole('button', { name: 'Add time manually' }))
    const dialog = within(screen.getByRole('dialog', { name: `Schedule time for ${STUDY}` }))
    fireEvent.change(dialog.getByLabelText('Date', { exact: false }), { target: { value: '2026-12-02' } })
    fireEvent.change(dialog.getByLabelText('Start time', { exact: false }), { target: { value: '10:00' } })
    fireEvent.change(dialog.getByLabelText('End time', { exact: false }), { target: { value: '12:00' } })
    const alternatives = dialog.getByRole('list', { name: 'Suggested alternatives' })
    const options = within(alternatives).getAllByRole('button')
    expect(options.map((b) => b.textContent)).toEqual([
      'Use Wednesday, Dec 2, 11:00 AM – 1:00 PM',
      'Use Thursday, Dec 3, 7:00 – 9:00 AM',
      'Use Wednesday, Dec 2, 1:00 – 3:00 PM',
    ])
    await user.click(must(options[1]))
    expect(dialog.getByLabelText('Date', { exact: false })).toHaveValue('2026-12-03')
    expect(dialog.getByLabelText('Start time', { exact: false })).toHaveValue('07:00')
    expect(dialog.getByLabelText('End time', { exact: false })).toHaveValue('09:00')
    expect(dialog.getByRole('button', { name: 'Save block' })).toBeVisible()
    expect(dialog.getByLabelText('Start time', { exact: false })).toHaveFocus()
  })
})

describe('SPEC §4.3 conflict in block details', () => {
  it('offers “Find a new time” from the block details', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, initial: conflictedSnapshot() })
    const { user } = renderApp({ repository })
    const card = await screen.findByRole('button', { name: /Study for a test.*conflicts with Advising/ })
    card.focus()
    await user.keyboard('{Enter}')
    const details = screen.getByRole('dialog', { name: STUDY })
    expect(within(details).getByText('Conflicts with Advising (12:00 – 12:30 PM)')).toBeVisible()
    await user.click(within(details).getByRole('button', { name: /^Find a new time/ }))
    expect(await screen.findByRole('dialog', { name: `Suggested times for ${STUDY}` })).toBeVisible()
  })
})
