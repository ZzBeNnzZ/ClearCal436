import { screen, within } from '@testing-library/react'
import type { AppSnapshot } from '../../../core/model/types'
import { createEvent, emptyDraft } from '../../../core/services/events'
import { setWeekStartsOn } from '../../../core/services/preferences'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { TEST_ZONE, demoRepository, renderApp } from '../../../test/render'

const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)

function crowdedDemo(): AppSnapshot {
  let s = buildDemoSnapshot()
  const titles = ['Advising', 'Library shift', 'Group call', 'Peer review', 'Errands', 'Yoga']
  titles.forEach((title, i) => {
    const hour = String(8 + i * 2).padStart(2, '0')
    const r = createEvent(
      { ...emptyDraft('2026-12-12', s), title, startTime: `${hour}:00`, endTime: `${hour}:30` },
      { id: `crowd-${String(i)}`, now: '2026-12-01T00:00:00.000Z', timeZone: TEST_ZONE },
    )(s)
    if (!r.ok) throw new Error('fixture')
    s = r.value
  })
  return s
}

describe('AT-03 month view', () => {
  it('derives the number of week rows from the month', async () => {
    renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-12-02' })
    expect(await screen.findByRole('table', { name: 'December 2026' })).toBeInTheDocument()
    expect(bodyRows()).toHaveLength(5)
  })

  it('shows 4 rows for February 2026 and 6 rows for August 2026', async () => {
    const repository = await demoRepository()
    const { unmount } = renderApp({ repository, route: '/calendar/month?date=2026-02-10' })
    await screen.findByRole('table', { name: 'February 2026' })
    expect(bodyRows()).toHaveLength(4)
    unmount()
    renderApp({ repository, route: '/calendar/month?date=2026-08-10' })
    await screen.findByRole('table', { name: 'August 2026' })
    expect(bodyRows()).toHaveLength(6)
  })

  it('starts weeks on Monday when chosen', async () => {
    const s = setWeekStartsOn(1)(buildDemoSnapshot())
    if (!s.ok) throw new Error('fixture')
    renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, initial: s.value }), route: '/calendar/month?date=2026-12-02' })
    const table = await screen.findByRole('table')
    expect(within(table).getAllByRole('columnheader')[0]).toHaveTextContent('Monday')
  })

  it('crosses the year boundary', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-12-02' })
    await screen.findByRole('table', { name: 'December 2026' })
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('table', { name: 'January 2027' })).toBeInTheDocument()
  })

  it('marks today and names each day with its event count', async () => {
    renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-12-02' })
    const todayButton = await screen.findByRole('button', { name: 'Wednesday, December 2, today, 2 events' })
    expect(todayButton).toHaveAttribute('aria-current', 'date')
  })

  it('shows at most three cards and opens the full day from the overflow button', async () => {
    const { user } = renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, initial: crowdedDemo() }), route: '/calendar/month?date=2026-12-12' })
    await screen.findByRole('table')
    const more = screen.getByRole('button', { name: '+3 more, all 6 events on Saturday, December 12' })
    await user.click(more)
    expect(screen.getByRole('heading', { level: 1, name: 'Saturday, December 12' })).toBeInTheDocument()
  })

  it('opens a day from its date button', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month?date=2026-12-02' })
    await user.click(await screen.findByRole('button', { name: 'Tuesday, December 1, 2 events' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Tuesday, December 1' })).toBeInTheDocument()
  })
})

describe('AT-03 week and agenda views', () => {
  it('lists each day of the week with its events', async () => {
    renderApp({ repository: await demoRepository(), route: '/calendar/week?date=2026-11-30' })
    const monday = await screen.findByRole('region', { name: 'Monday, November 30' })
    expect(within(monday).getAllByRole('button')).toHaveLength(3)
    expect(within(screen.getByRole('region', { name: 'Sunday, November 29' })).getByText('Nothing scheduled')).toBeInTheDocument()
  })

  it('lists only days with items in the agenda view', async () => {
    renderApp({ repository: await demoRepository(), route: '/calendar/agenda?date=2026-12-05' })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    expect(screen.queryByRole('heading', { level: 2, name: 'Saturday, December 5' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Monday, December 7' })).toBeInTheDocument()
  })

  it('switches views without changing data', async () => {
    const repository = await demoRepository()
    const before = (await repository.load())?.revision
    const { user } = renderApp({ repository, route: '/calendar/month?date=2026-12-02' })
    await screen.findByRole('table')
    await user.click(screen.getByRole('radio', { name: 'Week' }))
    expect(await screen.findByRole('region', { name: 'Monday, November 30' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Agenda' }))
    await user.click(screen.getByRole('radio', { name: 'Month' }))
    expect(screen.getByRole('table', { name: 'December 2026' })).toBeInTheDocument()
    expect((await repository.load())?.revision).toBe(before)
  })

  it('redirects /calendar to the month view', async () => {
    renderApp({ repository: await demoRepository(), route: '/calendar' })
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })
})

describe('AT-09 shared task block rendering', () => {
  it.each(['/today', '/calendar/month', '/calendar/week'])('shows the time and block number in %s', async (route) => {
    const s = buildDemoSnapshot()
    s.taskBlocks = [{ id: 'morning', taskId: 'demo-task-study', start: '2026-12-05T15:00:00.000Z', end: '2026-12-05T16:00:00.000Z' }]
    renderApp({ repository: new MemoryRepository({ timeZone: TEST_ZONE, initial: s }), route: route + '?date=2026-12-05' })
    expect(await screen.findByRole('button', { name: /9:00 – 10:00 AM.*Study for a test.*flexible task block 1 of 1/i })).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByText('Flexible task')).toBeVisible()
  })
})
