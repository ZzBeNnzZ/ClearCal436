import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { must } from '../../../test/must'
import { suggestPlans } from '../../scheduling/suggest'
import { resetFilters, setVisiblePriorities, setVisibleWeeks } from '../../services/preferences'
import type { AppSnapshot } from '../../model/types'
import { buildDayAgenda, itemsInRange } from '../agenda'
import { applyDisplayFilters, describeActiveFilters, filtersActive, weekKeyOf } from '../displayFilters'

function withPriorities(s: AppSnapshot): AppSnapshot {
  return { ...s, fixedEvents: s.fixedEvents.map((e) => (e.id === 'demo-evt-class12' ? { ...e, priority: 'high' as const } : e.id === 'demo-evt-job' ? { ...e, priority: 'low' as const } : e)) }
}
const MONDAY = '2026-11-30'
const mondayItems = (s: AppSnapshot) => must(itemsInRange(s, MONDAY, '2026-12-01', { visibleOnly: false }).get(MONDAY))
function run(s: AppSnapshot, cmd: (x: AppSnapshot) => { ok: boolean; value?: AppSnapshot }): AppSnapshot {
  const r = cmd(s)
  if (!r.ok || !r.value) throw new Error('command failed')
  return r.value
}

describe('AT-16 / AT-17 display filters', () => {
  it('shows everything by default', () => {
    const s = withPriorities(buildDemoSnapshot())
    const { shown, hiddenCount } = applyDisplayFilters(mondayItems(s), s)
    expect(shown.map((i) => i.title)).toEqual(['Class 1, 2', 'Club Meeting', 'Job'])
    expect(hiddenCount).toBe(0)
    expect(filtersActive(s)).toBe(false)
    expect(describeActiveFilters(s)).toBeNull()
  })

  it('filters by priority and counts what is hidden', () => {
    const s = run(withPriorities(buildDemoSnapshot()), setVisiblePriorities(['high']))
    expect(applyDisplayFilters(mondayItems(s), s)).toMatchObject({ shown: [{ title: 'Class 1, 2' }], hiddenCount: 2 })
    expect(describeActiveFilters(s)).toBe('Showing: High priority')
  })

  it('combines hidden calendars and priorities', () => {
    let s = withPriorities(buildDemoSnapshot())
    s = { ...s, preferences: { ...s.preferences, visibleCalendarIds: s.preferences.visibleCalendarIds.filter((id) => id !== 'demo-cal-class') } }
    s = run(s, setVisiblePriorities(['high', 'low']))
    expect(applyDisplayFilters(mondayItems(s), s).shown.map((i) => i.title)).toEqual(['Job'])
    expect(describeActiveFilters(s)).toBe('Showing: High, Low priority · Calendars hidden: Class')
  })

  it('filters by week only when asked (month view) and describes the weeks', () => {
    const s = run(withPriorities(buildDemoSnapshot()), setVisibleWeeks(['2026-12-06']))
    expect(weekKeyOf(MONDAY, s)).toBe('2026-11-29')
    expect(applyDisplayFilters(mondayItems(s), s).hiddenCount).toBe(0)
    expect(applyDisplayFilters(mondayItems(s), s, { weeks: true }).hiddenCount).toBe(3)
    expect(describeActiveFilters(s, { weeks: true })).toBe('Showing: Weeks of Dec 6 – Dec 12')
    expect(describeActiveFilters(s)).toBeNull()
  })

  it('reset shows every priority, week and calendar again', () => {
    let s = withPriorities(buildDemoSnapshot())
    s = { ...s, preferences: { ...s.preferences, visibleCalendarIds: [] } }
    s = run(run(s, setVisiblePriorities([])), setVisibleWeeks(['2026-11-29']))
    const reset = run(s, resetFilters())
    expect(reset.preferences).toMatchObject({ visiblePriorities: ['high', 'medium', 'low', 'unlisted'], visibleWeekKeys: [] })
    expect(reset.preferences.visibleCalendarIds).toEqual(s.calendars.map((c) => c.id))
    expect(filtersActive(reset, { weeks: true })).toBe(false)
  })

  it('Today agenda reports items hidden by filters; free time ignores filters', () => {
    const base = withPriorities(buildDemoSnapshot())
    const s = run(base, setVisiblePriorities(['medium']))
    const day = buildDayAgenda(s, MONDAY)
    expect(day.timed).toEqual([])
    expect(day.hiddenCount).toBe(3)
    expect(day.freeGaps).toEqual(buildDayAgenda(base, MONDAY).freeGaps)
  })

  it('never changes scheduling suggestions', () => {
    const base = withPriorities(buildDemoSnapshot())
    let filtered = run(run(base, setVisiblePriorities(['medium'])), setVisibleWeeks(['2027-01-03']))
    filtered = { ...filtered, preferences: { ...filtered.preferences, visibleCalendarIds: [] } }
    const now = new Date('2026-11-30T12:00:00.000Z')
    expect(suggestPlans(filtered, 'demo-task-study', now)).toEqual(suggestPlans(base, 'demo-task-study', now))
  })

  it('rejects unknown priorities and malformed week keys', () => {
    const s = buildDemoSnapshot()
    expect(setVisiblePriorities(['urgent' as never])(s).ok).toBe(false)
    expect(setVisibleWeeks(['2026-13-40'])(s).ok).toBe(false)
  })
})
