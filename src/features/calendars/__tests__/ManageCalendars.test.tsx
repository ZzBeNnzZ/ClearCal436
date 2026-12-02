import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { chooseCalendarAction, openEditCalendar } from '../../../test/calendarActions'
import { demoRepository, renderApp } from '../../../test/render'

const sidebar = () => screen.getByRole('region', { name: 'My calendars' })

const openManage = (user: UserEvent, name: string) => openEditCalendar(user, name)
describe('AT-04 calendar management', () => {
  it('adds, uses, hides and renames a calendar with every view agreeing', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })

    await user.click(within(sidebar()).getByRole('button', { name: 'Add calendar' }))
    const add = screen.getByRole('dialog', { name: 'Add calendar' })
    await user.type(within(add).getByRole('textbox', { name: /Calendar name/ }), 'Lab')
    await user.selectOptions(within(add).getByRole('combobox', { name: 'Default category' }), 'Exercise')
    await user.click(within(add).getByRole('button', { name: 'Add calendar' }))
    await waitFor(() => {
      expect(within(sidebar()).getByRole('checkbox', { name: /Lab/ })).toBeChecked()
    })

    const manage = await openManage(user, 'Lab')
    const name = within(manage).getByRole('textbox', { name: /Calendar name/ })
    await user.clear(name)
    await user.type(name, 'Labs')
    await user.click(within(manage).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(within(sidebar()).getByRole('checkbox', { name: /Labs/ })).toBeInTheDocument()
    })
    expect((await repository.load())?.calendars.find((c) => c.name === 'Labs')?.categoryId).toBe('cat-exercise')
  })

  it('rejects a duplicate calendar name with a field error', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await user.click(within(sidebar()).getByRole('button', { name: 'Add calendar' }))
    const add = screen.getByRole('dialog', { name: 'Add calendar' })
    await user.type(within(add).getByRole('textbox', { name: /Calendar name/ }), 'class')
    await user.click(within(add).getByRole('button', { name: 'Add calendar' }))
    expect(within(add).getByText('A calendar with this name already exists')).toBeInTheDocument()
  })

  it('deletes a calendar after moving its items, and Undo restores it', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/today?date=2026-11-30' })
    await screen.findByRole('heading', { level: 1, name: 'Monday, November 30' })
    await chooseCalendarAction(user, 'Class', 'Delete calendar')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete Class?' })
    expect(confirm).toHaveTextContent('This calendar has 2 items.')
    await user.click(within(confirm).getByRole('radio', { name: /Move them to/ }))
    await user.selectOptions(within(confirm).getByRole('combobox', { name: 'Destination calendar' }), 'Homework')
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(within(sidebar()).queryByRole('checkbox', { name: /^Class/ })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /Class 1, 2/ })).toBeInTheDocument()
    expect((await repository.load())?.fixedEvents.find((e) => e.id === 'demo-evt-class12')?.calendarId).toBe('demo-cal-homework')

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => {
      expect(within(sidebar()).getByRole('checkbox', { name: /^Class/ })).toBeInTheDocument()
    })
  })

  it('changes nothing when deletion is cancelled', async () => {
    const repository = await demoRepository()
    const before = (await repository.load())?.revision
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await chooseCalendarAction(user, 'Work', 'Delete calendar')
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect((await repository.load())?.revision).toBe(before)
  })
})
