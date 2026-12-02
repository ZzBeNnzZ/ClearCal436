import { screen, waitFor, within } from '@testing-library/react'
import { LocalStorageRepository } from '../../../data/repository/LocalStorageRepository'
import { chooseCalendarAction, openEditCalendar } from '../../../test/calendarActions'
import { FakeStorage } from '../../../test/fakeStorage'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'
import { setViewportNarrow } from '../../../test/setup'

const MONDAY = '/today?date=2026-11-30'

async function ready(heading = 'Monday, November 30') {
  return screen.findByRole('heading', { level: 1, name: heading })
}
const panel = () => screen.getByRole('complementary', { name: 'View options' })
const TOGGLE_NAME = /^(Hide )?view options$/i
const toggle = () => screen.getByRole('button', { name: TOGGLE_NAME })
const iconOf = (button: HTMLElement) => button.querySelector('svg')?.getAttribute('class') ?? ''

async function storageRepository(storage = new FakeStorage()) {
  const repository = new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' })
  await repository.reset('demo')
  return { storage, repository }
}

describe('FR-014 information density lives in the View options panel', () => {
  it('shows a titled panel with the three density options and short descriptions, outside the main content', async () => {
    renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    expect(within(panel()).getByRole('heading', { level: 2, name: 'View options' })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const group = within(panel()).getByRole('group', { name: 'Information density' })
    expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['minimal', 'balanced', 'detailed'])
    expect(within(group).getByRole('radio', { name: 'Minimal' })).toBeChecked()
    expect(within(group).getByRole('radio', { name: 'Minimal' })).toHaveAccessibleDescription('Essential information')
    expect(within(group).getByRole('radio', { name: 'Balanced' })).toHaveAccessibleDescription('Additional context')
    expect(within(group).getByRole('radio', { name: 'Detailed' })).toHaveAccessibleDescription('All event details')
    expect(within(screen.getByRole('main')).queryByRole('radio')).not.toBeInTheDocument()
  })

  it('keeps the density behavior: cards change, the change is announced and it persists across a reload', async () => {
    const { repository, storage } = await storageRepository()
    const { user, unmount } = renderApp({ repository, route: MONDAY })
    await ready()
    expect(screen.queryByText('Fixed event')).not.toBeInTheDocument()
    await user.click(within(panel()).getByRole('radio', { name: 'Detailed' }))
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Information density set to Detailed')
    })
    expect(screen.getAllByText('Fixed event').length).toBeGreaterThan(0)
    unmount()
    renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }), route: MONDAY })
    await ready()
    expect(within(panel()).getByRole('radio', { name: 'Detailed' })).toBeChecked()
  })

  it('moves between options with the arrow keys', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    within(panel()).getByRole('radio', { name: 'Minimal' }).focus()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => {
      expect(within(panel()).getByRole('radio', { name: 'Balanced' })).toBeChecked()
    })
  })
})

describe('FR-019 expanding and collapsing the panel', () => {
  it('has a toggle with a visible label that reflects and changes the state', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    await user.click(toggle())
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    })
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(toggle()).toHaveFocus()
  })

  it('sits in the date navigation row, right after the date picker, on Today and every Calendar view', async () => {
    for (const route of [MONDAY, '/calendar/month', '/calendar/week', '/calendar/agenda']) {
      const { unmount } = renderApp({ repository: await demoRepository(), route })
      await screen.findByRole('heading', { level: 1 })
      expect(within(screen.getByRole('banner')).queryByRole('button', { name: TOGGLE_NAME })).not.toBeInTheDocument()
      const picker = screen.getByLabelText('Go to date')
      expect(picker.compareDocumentPosition(toggle()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(screen.getByRole('main')).toContainElement(toggle())
      expect(picker.closest('div')?.parentElement).toBe(toggle().parentElement)
      unmount()
    }
  })

  it('names and illustrates the current state: Hide with a collapse icon while visible, otherwise View options with an expand icon', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    expect(toggle()).toHaveAccessibleName('Hide view options')
    expect(toggle()).toHaveTextContent('Hide view options')
    expect(iconOf(toggle())).toContain('panel-right-close')
    await user.click(toggle())
    await waitFor(() => {
      expect(toggle()).toHaveAccessibleName('View options')
    })
    expect(toggle()).toHaveTextContent('View options')
    expect(toggle()).not.toHaveTextContent('Hide')
    expect(iconOf(toggle())).toContain('panel-right-open')
    expect(toggle()).toHaveFocus()
  })

  it('shows "View options" with the expand icon while event details are displayed, even if the preference is expanded', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    expect((await repository.load())?.preferences.viewOptionsExpanded).toBe(true)
    await user.click(screen.getByRole('button', { name: /Class 1, 2/ }))
    await screen.findByRole('complementary', { name: 'Event details' })
    expect(toggle()).toHaveAccessibleName('View options')
    expect(iconOf(toggle())).toContain('panel-right-open')
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    await user.click(within(screen.getByRole('complementary', { name: 'Event details' })).getByRole('button', { name: 'Close event details' }))
    await waitFor(() => {
      expect(toggle()).toHaveAccessibleName('Hide view options')
    })
    expect(iconOf(toggle())).toContain('panel-right-close')
  })

  it('keeps the plain "View options" label on narrow screens, where the toggle opens a dialog', async () => {
    setViewportNarrow(true)
    renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    expect(toggle()).toHaveAccessibleName('View options')
    expect(iconOf(toggle())).toContain('panel-right-open')
  })

  it('collapses from a button inside the panel and returns focus to the toggle', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await user.click(within(panel()).getByRole('button', { name: 'Collapse view options panel' }))
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    })
    expect(toggle()).toHaveFocus()
  })

  it('moves focus to the panel heading when it is expanded', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await user.click(toggle())
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    })
    await user.click(toggle())
    await waitFor(() => {
      expect(within(panel()).getByRole('heading', { level: 2, name: 'View options' })).toHaveFocus()
    })
  })

  it('works with Enter and Space on the toggle', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    toggle().focus()
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    })
    await user.keyboard(' ')
    await waitFor(() => {
      expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    })
  })

  it('persists the collapsed state across a reload and restores it when expanded again', async () => {
    const { repository, storage } = await storageRepository()
    const { user, unmount } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(toggle())
    await waitFor(() => {
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    })
    unmount()
    const second = renderApp({ repository: new LocalStorageRepository({ timeZone: TEST_ZONE, storage: () => storage, today: () => '2026-11-30' }), route: MONDAY })
    await ready()
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    await second.user.click(toggle())
    await waitFor(() => {
      expect(toggle()).toHaveAttribute('aria-expanded', 'true')
    })
    expect(panel()).toBeInTheDocument()
  })

  it('is expanded for saved data that predates the preference', async () => {
    const repository = await demoRepository()
    const saved = await repository.load()
    if (!saved) throw new Error('expected data')
    const { viewOptionsExpanded: _omit, ...older } = saved.preferences
    await repository.commit({ ...saved, preferences: older }, saved.revision)
    renderApp({ repository, route: MONDAY })
    await ready()
    expect(panel()).toBeInTheDocument()
  })

  it('appears on Today and Calendar only', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month' })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    expect(toggle()).toBeInTheDocument()
    expect(panel()).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    await user.click(within(nav).getByRole('link', { name: 'Tasks' }))
    await screen.findByRole('heading', { level: 1, name: 'Tasks' })
    expect(screen.queryByRole('button', { name: TOGGLE_NAME })).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    await user.click(within(nav).getByRole('link', { name: 'Settings' }))
    await screen.findByRole('heading', { level: 1, name: 'Settings' })
    expect(screen.queryByRole('button', { name: TOGGLE_NAME })).not.toBeInTheDocument()
  })
})

describe('shared right column: View options and event details are mutually exclusive', () => {
  it('replaces View options with event details and restores it when the details close', async () => {
    const repository = await demoRepository()
    const before = await repository.load()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(screen.getByRole('button', { name: /Class 1, 2/ }))
    const details = await screen.findByRole('complementary', { name: 'Event details' })
    expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    await user.click(within(details).getByRole('button', { name: 'Close event details' }))
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Event details' })).not.toBeInTheDocument()
    })
    expect(panel()).toBeInTheDocument()
    // Selecting an event never writes the preference.
    expect(await repository.load()).toEqual(before)
  })

  it('lets the toggle bring View options back in place of the details', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await user.click(screen.getByRole('button', { name: /Class 1, 2/ }))
    await screen.findByRole('complementary', { name: 'Event details' })
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle())
    await waitFor(() => {
      expect(within(panel()).getByRole('heading', { level: 2, name: 'View options' })).toHaveFocus()
    })
    expect(screen.queryByRole('complementary', { name: 'Event details' })).not.toBeInTheDocument()
    expect(toggle()).toHaveAttribute('aria-expanded', 'true')
  })

  it('keeps a collapsed panel collapsed after the details close, so the main content gets the full width', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await user.click(toggle())
    await waitFor(() => {
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    })
    const saved = await repository.load()
    await user.click(screen.getByRole('button', { name: /Class 1, 2/ }))
    const details = await screen.findByRole('complementary', { name: 'Event details' })
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    await user.click(within(details).getByRole('button', { name: 'Close event details' }))
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Event details' })).not.toBeInTheDocument()
    })
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect((await repository.load())?.preferences.viewOptionsExpanded).toBe(false)
    expect(await repository.load()).toEqual(saved)
  })
})

describe('narrow screens use the modal dialog pattern', () => {
  it('opens View options in a dialog, applies density, closes with Escape and returns focus to the toggle', async () => {
    setViewportNarrow(true)
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    expect(screen.queryByRole('complementary', { name: 'View options' })).not.toBeInTheDocument()
    expect(toggle()).toHaveAttribute('aria-haspopup', 'dialog')
    await user.click(toggle())
    const dialog = await screen.findByRole('dialog', { name: 'View options' })
    await user.click(within(dialog).getByRole('radio', { name: 'Balanced' }))
    await waitFor(async () => {
      expect((await repository.load())?.preferences.density).toBe('balanced')
    })
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'View options' })).not.toBeInTheDocument()
    })
    expect(toggle()).toHaveFocus()
    // The narrow dialog never changes the persisted rail preference.
    expect((await repository.load())?.preferences.viewOptionsExpanded).toBe(true)
  })
})

describe('FR-022 undo stays correct while view options change', () => {
  async function deleteClubMeeting(user: ReturnType<typeof renderApp>['user']) {
    await user.click(screen.getByRole('button', { name: /Club Meeting/ }))
    const details = await screen.findByRole('complementary', { name: 'Event details' })
    await user.click(within(details).getByRole('button', { name: /^Delete$/ }))
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete Club Meeting?' })
    await user.click(within(confirm).getByRole('button', { name: /^Delete$/ }))
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Club Meeting/ })).not.toBeInTheDocument()
    })
  }

  it('Undo of an event deletion still works after collapsing the panel and changing density', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    await deleteClubMeeting(user)
    await user.click(within(panel()).getByRole('radio', { name: 'Detailed' }))
    await user.click(within(panel()).getByRole('button', { name: 'Collapse view options panel' }))
    await waitFor(() => {
      expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('button', { name: /Club Meeting/ })).toBeInTheDocument()
    expect(toggle()).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle())
    await waitFor(() => {
      expect(within(panel()).getByRole('radio', { name: 'Detailed' })).toBeChecked()
    })
  })

  it('an older event Undo never undoes a newer unrelated change or claims it restored the event', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    await deleteClubMeeting(user)
    // A newer, undoable change that shows no toast: rename a calendar.
    const edit = await openEditCalendar(user, 'Homework')
    const name = within(edit).getByRole('textbox', { name: /Calendar name/ })
    await user.clear(name)
    await user.type(name, 'Study')
    await user.click(within(edit).getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => {
      expect((await repository.load())?.calendars.find((c) => c.id === 'demo-cal-homework')?.name).toBe('Study')
    })
    const after = await repository.load()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('can no longer be undone')
    })
    expect(screen.queryByRole('button', { name: /Club Meeting/ })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).not.toHaveTextContent('Restored')
    expect(await repository.load()).toEqual(after)
  })

  it('Undo of a calendar deletion still works after view options change', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: MONDAY })
    await ready()
    const sidebar = screen.getByRole('region', { name: 'My calendars' })
    await chooseCalendarAction(user, 'Personal', 'Delete calendar')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete Personal?' })
    await user.click(within(confirm).getByRole('radio', { name: /Move them to/ }))
    await user.click(within(confirm).getByRole('button', { name: /^Delete$/ }))
    await waitFor(() => {
      expect(within(sidebar).queryByRole('checkbox', { name: /^Personal/ })).not.toBeInTheDocument()
    })
    await user.click(within(panel()).getByRole('radio', { name: 'Balanced' }))
    await user.click(toggle())
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => {
      expect(within(sidebar).getByRole('checkbox', { name: /^Personal/ })).toBeInTheDocument()
    })
  })

  it('an older calendar Undo is refused after a newer change', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: MONDAY })
    await ready()
    const sidebar = screen.getByRole('region', { name: 'My calendars' })
    await chooseCalendarAction(user, 'Personal', 'Delete calendar')
    const confirm = await screen.findByRole('alertdialog', { name: 'Delete Personal?' })
    await user.click(within(confirm).getByRole('radio', { name: /Move them to/ }))
    await user.click(within(confirm).getByRole('button', { name: /^Delete$/ }))
    await waitFor(() => {
      expect(within(sidebar).queryByRole('checkbox', { name: /^Personal/ })).not.toBeInTheDocument()
    })
    const edit = await openEditCalendar(user, 'Work')
    const name = within(edit).getByRole('textbox', { name: /Calendar name/ })
    await user.clear(name)
    await user.type(name, 'Job')
    await user.click(within(edit).getByRole('button', { name: 'Save changes' }))
    await waitFor(async () => {
      expect((await repository.load())?.calendars.find((c) => c.id === 'demo-cal-work')?.name).toBe('Job')
    })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('can no longer be undone')
    })
    expect(within(sidebar).queryByRole('checkbox', { name: /^Personal/ })).not.toBeInTheDocument()
  })
})
