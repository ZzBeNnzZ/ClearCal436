import { fireEvent, screen, within } from '@testing-library/react'
import { demoRepository, renderApp } from '../../../test/render'

describe('AT-11 windows', () => {
  it('shows the all-days 7 AM to midnight default, saves weekdays and restores them after reload', async () => {
    const repository = await demoRepository()
    const { user, unmount } = renderApp({ repository, route: '/settings' })
    const row = within(await screen.findByRole('group', { name: 'Time window 1' }))
    expect(row.getByLabelText('Start time')).toHaveValue('07:00')
    expect(row.getAllByRole('checkbox', { checked: true })).toHaveLength(8)
    for (const name of ['Sunday', 'Saturday', 'Until midnight']) {
      row.getByRole('checkbox', { name }).focus()
      await user.keyboard('[Space]')
    }
    fireEvent.change(row.getByLabelText('Start time'), { target: { value: '09:00' } })
    fireEvent.change(row.getByLabelText('End time'), { target: { value: '17:00' } })
    screen.getByRole('button', { name: 'Save scheduling hours' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Scheduling hours saved')).toBeInTheDocument()
    expect((await repository.load())?.preferences.schedulingWindows).toEqual([{ daysOfWeek: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '17:00' }])
    unmount()
    renderApp({ repository, route: '/settings' })
    const reloaded = within(await screen.findByRole('group', { name: 'Time window 1' }))
    expect(reloaded.getByLabelText('End time')).toHaveValue('17:00')
    expect(reloaded.getByRole('checkbox', { name: 'Sunday' })).not.toBeChecked()
  })

  it('focuses a linked error for missing days and cancels unsaved changes', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/settings' })
    const row = within(await screen.findByRole('group', { name: 'Time window 1' }))
    for (const box of within(row.getByRole('group', { name: 'Days' })).getAllByRole('checkbox')) await user.click(box)
    await user.click(screen.getByRole('button', { name: 'Save scheduling hours' }))
    expect(screen.getByRole('alert', { name: 'Fix 1 problem' })).toHaveFocus()
    await user.click(screen.getByRole('link', { name: 'Choose at least one day' }))
    expect(row.getByRole('checkbox', { name: 'Sunday' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(row.getAllByRole('checkbox', { checked: true })).toHaveLength(8)
  })
})
