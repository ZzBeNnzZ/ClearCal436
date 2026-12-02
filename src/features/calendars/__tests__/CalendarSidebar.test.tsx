import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { calendarsSection, deleteCalendarThroughMenu, openEditCalendar } from '../../../test/calendarActions'
import { FakeStorage } from '../../../test/fakeStorage'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'

const MONDAY = '/today?date=2026-11-30'
const ready = () => screen.findByRole('heading', { level: 1, name: 'Monday, November 30' })
const sectionHeadingButton = () => within(calendarsSection()).getByRole('button', { name: 'My calendars' })
const checkbox = (name: RegExp | string) => within(calendarsSection()).getByRole('checkbox', { name })
const selectAll = () => within(calendarsSection()).getByRole('button', { name: 'Select all' })
const deselectAll = () => within(calendarsSection()).getByRole('button', { name: 'Deselect all' })

describe('FR-004 My calendars section', () => {
  it('is separated from the navigation by a divider and has a collapsible heading with a compact add button', async () => {
    renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    expect(calendarsSection()).toHaveClass('border-t')
    expect(within(calendarsSection()).getByRole('heading', { level: 2 })).toContainElement(sectionHeadingButton())
    expect(sectionHeadingButton()).toHaveAttribute('aria-expanded', 'true')
    const add = within(calendarsSection()).getByRole('button', { name: 'Add calendar' })
    expect(add).not.toHaveTextContent(/\w/)
  })

  it('shows each calendar as checkbox, name and action menu, without a category in parentheses', async () => {
    renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    const row = checkbox('Class').closest('li')
    if (!row) throw new Error('row missing')
    expect(row).not.toHaveTextContent('(')
    expect(row).toHaveTextContent('Class')
    const controls = within(row).getAllByRole('checkbox').concat(within(row).getAllByRole('button'))
    expect(controls.map((c) => c.getAttribute('aria-label') ?? c.getAttribute('type'))).toEqual(['checkbox', 'Actions for Class'])
    expect(within(calendarsSection()).queryByRole('button', { name: /Manage/ })).not.toBeInTheDocument()
    expect(checkbox('Class')).toHaveAccessibleName('Class')
  })

  it('shows a tooltip for the add button on hover and keyboard focus', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    const add = within(calendarsSection()).getByRole('button', { name: 'Add calendar' })
    await user.hover(add)
    expect(screen.getByText('Add calendar', { selector: 'span[aria-hidden="true"]' })).toBeInTheDocument()
    await user.unhover(add)
    expect(screen.queryByText('Add calendar', { selector: 'span[aria-hidden="true"]' })).not.toBeInTheDocument()
    add.focus()
    await waitFor(() => {
      expect(screen.getByText('Add calendar', { selector: 'span[aria-hidden="true"]' })).toBeInTheDocument()
    })
  })

  it('wraps a long calendar name instead of truncating or overflowing', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    const longName = 'Advanced human computer interaction studio seminar sec 2'
    await user.click(within(calendarsSection()).getByRole('button', { name: 'Add calendar' }))
    await user.type(within(screen.getByRole('dialog', { name: 'Add calendar' })).getByRole('textbox', { name: /Calendar name/ }), longName)
    await user.click(within(screen.getByRole('dialog', { name: 'Add calendar' })).getByRole('button', { name: 'Add calendar' }))
    const name = await within(calendarsSection()).findByText(longName)
    expect(name.className).toMatch(/break-words|wrap-anywhere/)
    expect(name.className).not.toMatch(/truncate/)
  })
})

describe('FR-004 / FR-019 collapsing the section', () => {
  it('shows only the heading, chevron and add button when collapsed, and never changes visibility or contents', async () => {
    const repository = await demoRepository()
    const before = await repository.load()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(sectionHeadingButton())
    await waitFor(() => {
      expect(sectionHeadingButton()).toHaveAttribute('aria-expanded', 'false')
    })
    expect(within(calendarsSection()).queryByRole('checkbox')).not.toBeInTheDocument()
    expect(within(calendarsSection()).queryByRole('button', { name: 'Select all' })).not.toBeInTheDocument()
    expect(within(calendarsSection()).queryByText(/calendars visible/)).not.toBeInTheDocument()
    expect(within(calendarsSection()).getByRole('button', { name: 'Add calendar' })).toBeInTheDocument()
    const after = await repository.load()
    // Persisting the state is a real commit, so the revision moves, but nothing else changes.
    expect(after?.revision).toBe((before?.revision ?? 0) + 1)
    expect(after?.preferences.calendarsExpanded).toBe(false)
    expect(after?.preferences.visibleCalendarIds).toEqual(before?.preferences.visibleCalendarIds)
    expect({ ...after, revision: 0, preferences: { ...after?.preferences, calendarsExpanded: true } }).toEqual({ ...before, revision: 0 })
    // Events of hidden-from-the-list calendars are still on screen.
    expect(screen.getByRole('button', { name: /Class 1, 2/ })).toBeInTheDocument()
    await user.click(sectionHeadingButton())
    await waitFor(() => {
      expect(checkbox('Class')).toBeChecked()
    })
  })

  it('persists across a reload', async () => {
    const storage = new FakeStorage()
    const first = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' })
    await first.reset('demo')
    const { user, unmount } = renderApp({ repository: first, route: MONDAY })
    await ready()
    await user.click(sectionHeadingButton())
    await waitFor(() => {
      expect(sectionHeadingButton()).toHaveAttribute('aria-expanded', 'false')
    })
    unmount()
    renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }), route: MONDAY })
    await ready()
    expect(sectionHeadingButton()).toHaveAttribute('aria-expanded', 'false')
    expect(within(calendarsSection()).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('does not replace or invalidate an Undo that is on offer', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await deleteCalendarThroughMenu(user, 'Personal')
    await user.click(sectionHeadingButton())
    await waitFor(() => {
      expect(sectionHeadingButton()).toHaveAttribute('aria-expanded', 'false')
    })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await user.click(sectionHeadingButton())
    await waitFor(() => {
      expect(checkbox('Personal')).toBeInTheDocument()
    })
  })
})

describe('FR-004 Select all and Deselect all', () => {
  it('shows outlined labelled buttons and a visibility count', async () => {
    renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    expect(selectAll()).toBeDisabled()
    expect(deselectAll()).toBeEnabled()
    expect(selectAll().className).toContain('border-line-control')
    expect(deselectAll().className).toContain('border-line-control')
    expect(within(calendarsSection()).getByText('6 of 6 calendars visible')).toBeInTheDocument()
  })

  it('updates the count for individual toggles', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await user.click(checkbox('Work'))
    await user.click(checkbox('Class'))
    await waitFor(() => {
      expect(within(calendarsSection()).getByText('4 of 6 calendars visible')).toBeInTheDocument()
    })
    expect(selectAll()).toBeEnabled()
    expect(deselectAll()).toBeEnabled()
  })

  it('deselects and selects every calendar in one commit each, moving focus to the surviving button and announcing', async () => {
    const repository = await demoRepository()
    const start = (await repository.load())?.revision ?? 0
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(deselectAll())
    await waitFor(() => {
      expect(within(calendarsSection()).getByText('0 of 6 calendars visible')).toBeInTheDocument()
    })
    expect((await repository.load())?.revision).toBe(start + 1)
    expect((await repository.load())?.preferences.visibleCalendarIds).toEqual([])
    expect(deselectAll()).toBeDisabled()
    expect(selectAll()).toBeEnabled()
    expect(selectAll()).toHaveFocus()
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('All calendars hidden')
    })
    expect(screen.queryByRole('button', { name: /Class 1, 2/ })).not.toBeInTheDocument()
    expect(within(calendarsSection()).getAllByRole('checkbox').every((c) => !(c as HTMLInputElement).checked)).toBe(true)

    await user.click(selectAll())
    await waitFor(() => {
      expect(within(calendarsSection()).getByText('6 of 6 calendars visible')).toBeInTheDocument()
    })
    expect((await repository.load())?.revision).toBe(start + 2)
    expect(selectAll()).toBeDisabled()
    expect(deselectAll()).toHaveFocus()
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('All calendars shown')
    })
    expect(await screen.findByRole('button', { name: /Class 1, 2/ })).toBeInTheDocument()
    expect((await repository.load())?.fixedEvents).toEqual((await demoRepository().then((r) => r.load()))?.fixedEvents)
  })

  it('leaves Undo for an earlier deletion working after visibility changes', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await deleteCalendarThroughMenu(user, 'Personal')
    await user.click(checkbox('Work'))
    await user.click(deselectAll())
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => {
      expect(checkbox('Personal')).toBeChecked()
    })
    expect(checkbox('Work')).not.toBeChecked()
    expect(checkbox('Class')).not.toBeChecked()
    expect(screen.getByRole('status')).not.toHaveTextContent('can no longer')
  })

  it('handles an empty calendar list gracefully', async () => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' })
    await repository.reset('empty')
    renderApp({ repository, route: '/today' })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(within(calendarsSection()).getByText('No calendars yet.')).toBeInTheDocument()
    expect(within(calendarsSection()).queryByRole('button', { name: /Select all|Deselect all/ })).not.toBeInTheDocument()
    expect(within(calendarsSection()).queryByText(/calendars? visible/)).not.toBeInTheDocument()
    expect(within(calendarsSection()).getByRole('button', { name: 'Add calendar' })).toBeInTheDocument()
  })
})

describe('FR-004 hidden calendars still count for scheduling and creation', () => {
  it('still reports overlaps with hidden calendars when placing task time by hand', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/tasks' })
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    await user.click(deselectAll())
    await waitFor(() => {
      expect(deselectAll()).toBeDisabled()
    })
    const row = screen.getByRole('listitem', { name: 'Study for a test' })
    await user.click(within(row).getByRole('button', { name: 'Add time manually' }))
    const dialog = await screen.findByRole('dialog', { name: 'Schedule time for Study for a test' })
    fireEvent.change(within(dialog).getByLabelText('Date'), { target: { value: '2026-11-30' } })
    fireEvent.change(within(dialog).getByLabelText('Start time'), { target: { value: '08:30' } })
    fireEvent.change(within(dialog).getByLabelText('End time'), { target: { value: '09:30' } })
    expect(await within(dialog).findByText(/Overlaps Class 1, 2/)).toBeInTheDocument()
  })

  it('lets you create an event and a task when no calendar is visible, and says the calendar is hidden', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(deselectAll())
    await waitFor(() => {
      expect(deselectAll()).toBeDisabled()
    })
    await user.click(screen.getByRole('button', { name: 'Add event' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add event' })
    expect(within(dialog).getByRole('combobox', { name: /Calendar/ })).toHaveDisplayValue('Class')
    expect(within(dialog).getByText(/This calendar is hidden/)).toBeInTheDocument()
    await user.type(within(dialog).getByRole('textbox', { name: /Title/ }), 'Hidden planning')
    // Wednesday 9–10 AM overlaps Class 1, 2, so pick a free hour.
    fireEvent.change(within(dialog).getByLabelText('Start time'), { target: { value: '12:00' } })
    fireEvent.change(within(dialog).getByLabelText('End time'), { target: { value: '13:00' } })
    await user.click(within(dialog).getByRole('button', { name: 'Save event' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Add event' })).not.toBeInTheDocument()
    })
    expect((await repository.load())?.fixedEvents.some((e) => e.title === 'Hidden planning' && e.calendarId === 'demo-cal-class')).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Add event' }))
    const again = await screen.findByRole('dialog', { name: 'Add event' })
    await user.click(within(again).getByRole('radio', { name: 'Flexible task' }))
    await user.type(within(again).getByRole('textbox', { name: /Title/ }), 'Hidden task')
    await user.click(within(again).getByRole('button', { name: 'Save task' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Add event' })).not.toBeInTheDocument()
    })
    expect((await repository.load())?.flexibleTasks.some((t) => t.title === 'Hidden task')).toBe(true)
  })

  it('does not show the hidden-calendar note for a visible calendar', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await user.click(screen.getByRole('button', { name: 'Add event' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add event' })
    expect(within(dialog).queryByText(/This calendar is hidden/)).not.toBeInTheDocument()
  })
})

describe('FR-004 row action menu', () => {
  it('opens the Edit dialog from the menu with the existing values and no delete button inside', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    const edit = await openEditCalendar(user, 'Class')
    expect(within(edit).getByRole('textbox', { name: /Calendar name/ })).toHaveValue('Class')
    expect(within(edit).getByRole('combobox', { name: 'Default category' })).toHaveDisplayValue('Class')
    expect(within(edit).getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
    expect(within(edit).queryByRole('button', { name: 'Delete calendar' })).not.toBeInTheDocument()
    await user.click(within(edit).getByRole('button', { name: 'Cancel' }))
    expect(within(calendarsSection()).getByRole('button', { name: 'Actions for Class' })).toHaveFocus()
  })

  it('returns focus to the next calendar after deleting one, the previous one after the last, and Add calendar after the only one', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await deleteCalendarThroughMenu(user, 'Class')
    await waitFor(() => {
      expect(checkbox('Homework')).toHaveFocus()
    })
    await deleteCalendarThroughMenu(user, 'Work')
    await waitFor(() => {
      expect(checkbox('Exercise')).toHaveFocus()
    })
    for (const name of ['Homework', 'Meetings', 'Personal']) await deleteCalendarThroughMenu(user, name)
    await deleteCalendarThroughMenu(user, 'Exercise')
    await waitFor(() => {
      expect(within(calendarsSection()).getByRole('button', { name: 'Add calendar' })).toHaveFocus()
    })
    expect(within(calendarsSection()).getByText('No calendars yet.')).toBeInTheDocument()
  })

  it('keeps the deletion confirmation, and its Undo is revision-aware', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await deleteCalendarThroughMenu(user, 'Personal')
    expect(screen.queryByRole('checkbox', { name: 'Personal' })).not.toBeInTheDocument()
    // A newer undoable change (a rename) makes the older Undo unavailable.
    const edit = await openEditCalendar(user, 'Work')
    const name = within(edit).getByRole('textbox', { name: /Calendar name/ })
    await user.clear(name)
    await user.type(name, 'Job')
    await user.click(within(edit).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      expect(checkbox('Job')).toBeInTheDocument()
    })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('can no longer be undone')
    })
    expect((await repository.load())?.calendars.some((c) => c.id === 'demo-cal-personal')).toBe(false)
  })
})

describe('FR-004 Add and Edit calendar dialogs', () => {
  it('uses the refined labels, placeholder and explanation, and previews the calendar live', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await user.click(within(calendarsSection()).getByRole('button', { name: 'Add calendar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add calendar' })
    const name = within(dialog).getByRole('textbox', { name: /Calendar name/ })
    expect(name).toHaveAttribute('placeholder', 'e.g. CSCE 436, Personal')
    expect(within(dialog).getByRole('combobox', { name: 'Default category' })).toBeInTheDocument()
    expect(within(dialog).getByText('New events in this calendar use this category by default. Individual events can use a different category.')).toBeInTheDocument()
    expect(within(dialog).queryByText('Name')).not.toBeInTheDocument()
    const preview = within(dialog).getByRole('group', { name: 'Sidebar preview' })
    expect(preview).toHaveTextContent('Calendar name')
    await user.type(name, 'Studio')
    expect(preview).toHaveTextContent('Studio')
    expect(preview).toHaveTextContent('Other category')
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Default category' }), 'Exercise')
    expect(preview).toHaveTextContent('Exercise category')
    const icon = preview.querySelectorAll('svg')[1]
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon?.getAttribute('style')).toContain('#A16207')
  })

  it('keeps validation and cancel behavior', async () => {
    const repository = await demoRepository()
    const before = (await repository.load())?.revision
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(within(calendarsSection()).getByRole('button', { name: 'Add calendar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add calendar' })
    await user.type(within(dialog).getByRole('textbox', { name: /Calendar name/ }), 'class')
    await user.click(within(dialog).getByRole('button', { name: 'Add calendar' }))
    expect(within(dialog).getByText('A calendar with this name already exists')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect((await repository.load())?.revision).toBe(before)
  })
})
