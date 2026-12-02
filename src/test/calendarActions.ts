import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'

export const calendarsSection = () => screen.getByRole('region', { name: 'My calendars' })

/** Open a calendar row's three-dot menu and choose an action (the action runs just after the menu closes). */
export async function chooseCalendarAction(user: UserEvent, calendarName: string, action: 'Edit calendar' | 'Delete calendar') {
  await user.click(within(calendarsSection()).getByRole('button', { name: `Actions for ${calendarName}` }))
  await user.click(await screen.findByRole('menuitem', { name: action }))
}

/** Open the Edit dialog of a calendar. */
export async function openEditCalendar(user: UserEvent, calendarName: string) {
  await chooseCalendarAction(user, calendarName, 'Edit calendar')
  return screen.findByRole('dialog', { name: `Edit ${calendarName}` })
}

/** Delete a calendar, moving or deleting its items, and confirm. */
export async function deleteCalendarThroughMenu(user: UserEvent, calendarName: string) {
  await chooseCalendarAction(user, calendarName, 'Delete calendar')
  const confirm = await screen.findByRole('alertdialog', { name: `Delete ${calendarName}?` })
  const move = within(confirm).queryByRole('radio', { name: /Move them to/ })
  if (move) await user.click(move)
  await user.click(within(confirm).getByRole('button', { name: /^Delete$/ }))
  await waitFor(() => {
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
}
