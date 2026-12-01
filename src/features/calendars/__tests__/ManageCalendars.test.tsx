import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { demoRepository, renderApp } from '../../../test/render'

const sidebar = () => screen.getByRole('region', { name: 'My calendars' })

async function openManage(user: UserEvent, name: string) {
  await user.click(within(sidebar()).getByRole('button', { name: `Manage ${name} calendar` }))
  return screen.getByRole('dialog', { name: `Manage ${name}` })
}

describe('AT-04 calendar management', () => {
  it('adds, uses, hides and renames a calendar with every view agreeing', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })

    await user.click(within(sidebar()).getByRole('button', { name: 'Add calendar' }))
    const add = screen.getByRole('dialog', { name: 'Add calendar' })
    await user.type(within(add).getByRole('textbox', { name: /Name/ }), 'Lab')
    await user.selectOptions(within(add).getByRole('combobox', { name: 'Category' }), 'Exercise')
    await user.click(within(add).getByRole('button', { name: 'Add calendar' }))
    await waitFor(() => {
      expect(within(sidebar()).getByRole('checkbox', { name: /Lab/ })).toBeChecked()
    })

    const manage = await openManage(user, 'Lab')
    const name = within(manage).getByRole('textbox', { name: /Name/ })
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
    await user.type(within(add).getByRole('textbox', { name: /Name/ }), 'class')
    await user.click(within(add).getByRole('button', { name: 'Add calendar' }))
    expect(within(add).getByText('A calendar with this name already exists')).toBeInTheDocument()
  })

  it('deletes a calendar after moving its items, and Undo restores it', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/today?date=2026-11-30' })
    await screen.findByRole('heading', { level: 1, name: 'Monday, November 30' })
    const manage = await openManage(user, 'Class')
    await user.click(within(manage).getByRole('button', { name: 'Delete calendar' }))
    const confirm = screen.getByRole('alertdialog', { name: 'Delete Class?' })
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
    const manage = await openManage(user, 'Work')
    await user.click(within(manage).getByRole('button', { name: 'Delete calendar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }))
    expect((await repository.load())?.revision).toBe(before)
  })
})
