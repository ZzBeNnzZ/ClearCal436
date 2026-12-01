import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { demoRepository, renderApp } from '../../../test/render'

const setValue = (label: string | RegExp, value: string) => {
  const dialog = screen.getByRole('dialog')
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } })
}

async function openAddDialog(user: UserEvent) {
  await screen.findByRole('heading', { level: 1, name: 'Today' })
  await user.click(screen.getByRole('button', { name: 'Add event' }))
  return screen.getByRole('dialog', { name: 'Add event' })
}

async function openEditFor(user: UserEvent, cardName: RegExp) {
  await screen.findByRole('heading', { level: 1 })
  await user.click(screen.getByRole('button', { name: cardName }))
  await user.click(within(screen.getByRole('complementary', { name: 'Event details' })).getByRole('button', { name: 'Edit' }))
  return screen.getByRole('dialog', { name: 'Edit event' })
}

describe('AT-07 create and validate', () => {
  it('creates an event that appears on Today and in the month view without reload', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    const dialog = await openAddDialog(user)
    await user.type(within(dialog).getByRole('textbox', { name: /Title/ }), 'Seminar')
    setValue('Start time', '13:00')
    setValue('End time', '14:00')
    await user.click(within(dialog).getByRole('button', { name: 'Save event' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /Seminar/ })).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Calendar' }))
    expect(await screen.findByRole('button', { name: /Wednesday December 2, 1:00 – 2:00 PM, Seminar/ })).toBeInTheDocument()
  })

  it('shows an error summary, links to the field and keeps typed input', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    const dialog = await openAddDialog(user)
    await user.type(within(dialog).getByRole('textbox', { name: /Title/ }), 'Seminar')
    setValue('Start time', '14:00')
    setValue('End time', '13:00')
    await user.click(within(dialog).getByRole('button', { name: 'Save event' }))
    const summary = within(dialog).getByRole('alert')
    expect(summary).toHaveTextContent('Fix 1 problem')
    expect(summary).toHaveFocus()
    await user.click(within(summary).getByRole('link', { name: 'End time must be after start time' }))
    expect(within(dialog).getByLabelText('End time')).toHaveFocus()
    expect(within(dialog).getByLabelText('End time')).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).getByRole('textbox', { name: /Title/ })).toHaveValue('Seminar')
  })

  it('asks before saving an overlapping event', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository })
    const dialog = await openAddDialog(user)
    await user.type(within(dialog).getByRole('textbox', { name: /Title/ }), 'Dentist')
    setValue('Start time', '10:00')
    setValue('End time', '12:00')
    await user.click(within(dialog).getByRole('button', { name: 'Save event' }))
    expect(within(dialog).getByText(/Overlaps Class 1, 2/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save anyway' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect((await repository.load())?.fixedEvents.some((e) => e.title === 'Dentist')).toBe(true)
  })

  it('applies no change on Cancel', async () => {
    const repository = await demoRepository()
    const before = (await repository.load())?.revision
    const { user } = renderApp({ repository })
    const dialog = await openAddDialog(user)
    await user.type(within(dialog).getByRole('textbox', { name: /Title/ }), 'Nope')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect((await repository.load())?.revision).toBe(before)
  })

  it('creates a weekly repeating event on chosen days', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository })
    const dialog = await openAddDialog(user)
    await user.type(within(dialog).getByRole('textbox', { name: /Title/ }), 'Lab')
    setValue('Start time', '15:00')
    setValue('End time', '16:00')
    await user.click(within(dialog).getByRole('radio', { name: 'Weekly' }))
    const days = within(dialog).getByRole('group', { name: 'Repeat on' })
    await user.click(within(days).getByRole('checkbox', { name: 'Friday' }))
    await user.click(within(dialog).getByRole('button', { name: 'Save event' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    const lab = (await repository.load())?.fixedEvents.find((e) => e.title === 'Lab')
    expect(lab?.recurrence).toEqual({ frequency: 'weekly', interval: 1, weekdays: [3, 5] })
  })
})

describe('AT-10 occurrence and series edits', () => {
  it('changes only this occurrence', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    const dialog = await openEditFor(user, /Class 1, 2/)
    expect(within(dialog).getByRole('radio', { name: /Only this event/ })).toBeChecked()
    const title = within(dialog).getByRole('textbox', { name: /Title/ })
    await user.clear(title)
    await user.type(title, 'Review session')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('button', { name: /Review session/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(screen.getByRole('button', { name: /Class 1, 2/ })).toBeInTheDocument()
  })

  it('changes every event in the series', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    const dialog = await openEditFor(user, /Class 1, 2/)
    await user.click(within(dialog).getByRole('radio', { name: /All events in the series/ }))
    const title = within(dialog).getByRole('textbox', { name: /Title/ })
    await user.clear(title)
    await user.type(title, 'HCI lecture')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await screen.findByRole('button', { name: /HCI lecture/ })
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    expect(screen.getByRole('button', { name: /HCI lecture/ })).toBeInTheDocument()
  })
})

describe('FR-022 delete with undo', () => {
  it('deletes a whole series after confirmation and restores it with Undo', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/today?date=2026-11-30' })
    await screen.findByRole('heading', { level: 1, name: 'Monday, November 30' })
    await user.click(screen.getByRole('button', { name: /Club Meeting/ }))
    await user.click(within(screen.getByRole('complementary', { name: 'Event details' })).getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Club Meeting?' })
    await user.click(within(dialog).getByRole('radio', { name: /All events in the series/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Club Meeting/ })).not.toBeInTheDocument()
    })
    expect(screen.getByText('Deleted Club Meeting')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('button', { name: /Club Meeting/ })).toBeInTheDocument()
    expect((await repository.load())?.fixedEvents.some((e) => e.id === 'demo-evt-club')).toBe(true)
  })

  it('cancels deletion without changes', async () => {
    const repository = await demoRepository()
    const before = (await repository.load())?.revision
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(screen.getByRole('button', { name: /Job/ }))
    await user.click(within(screen.getByRole('complementary', { name: 'Event details' })).getByRole('button', { name: 'Delete' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect((await repository.load())?.revision).toBe(before)
  })
})
