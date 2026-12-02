import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import type { AppSnapshot, FixedEvent } from '../../model/types'
import { instantFromLocal } from '../../time/dates'
import { findBlockConflicts } from '../conflicts'

const ZONE = 'America/Chicago'
const iso = (date: string, time: string) => instantFromLocal(date, time, ZONE)
const NOW = new Date(iso('2026-11-30', '06:00'))

function withAdvising(busy: boolean, date = '2026-11-30'): AppSnapshot {
  const s = buildDemoSnapshot()
  s.taskBlocks.push({ id: 'b1', taskId: 'demo-task-study', start: iso(date, '11:00'), end: iso(date, '14:00') })
  const event: FixedEvent = {
    id: 'advising', type: 'fixed', calendarId: 'demo-cal-meetings', categoryId: 'cat-meetings', title: 'Advising', priority: 'unlisted',
    tags: [], createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), busy,
    span: { allDay: false, start: iso(date, '12:00'), end: iso(date, '12:30'), timeZone: ZONE },
  }
  s.fixedEvents.push(event)
  return s
}

describe('SPEC §4.3 conflict detection for accepted blocks', () => {
  it('names the new commitment that overlaps a confirmed block', () => {
    const conflicts = findBlockConflicts(withAdvising(true), NOW)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]).toMatchObject({ blockId: 'b1', taskId: 'demo-task-study' })
    expect(conflicts[0]?.with.map((i) => i.title)).toEqual(['Advising'])
  })

  it('ignores free (not busy) events', () => {
    expect(findBlockConflicts(withAdvising(false), NOW)).toEqual([])
  })

  it('ignores blocks that are already over', () => {
    expect(findBlockConflicts(withAdvising(true), new Date(iso('2026-11-30', '15:00')))).toEqual([])
  })

  it('flags a block that overlaps another task’s block', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push(
      { id: 'b1', taskId: 'demo-task-study', start: iso('2026-11-30', '11:00'), end: iso('2026-11-30', '14:00') },
      { id: 'b2', taskId: 'demo-task-gym', start: iso('2026-11-30', '13:00'), end: iso('2026-11-30', '15:00') },
    )
    expect(findBlockConflicts(s, NOW).map((c) => [c.blockId, c.with.map((i) => i.title)])).toEqual([
      ['b1', ['Gym']],
      ['b2', ['Study for a test']],
    ])
  })
})
