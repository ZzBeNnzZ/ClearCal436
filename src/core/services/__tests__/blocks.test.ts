import { must } from '../../../test/must'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { taskProgress } from '../../schedule/taskStatus'
import { instantFromLocal } from '../../time/dates'
import { addBlock, blockWarnings, cancelBlock, moveBlock } from '../blocks'

const at = (time: string, date = '2026-11-30') => instantFromLocal(date, time, 'America/Chicago')
const study = 'demo-task-study'
const now = at('07:00')

describe('AT-14 manual blocks', () => {
  it('accepts ending at the deadline and warns one minute later', () => {
    const s = buildDemoSnapshot()
    const warnings = (end: string) => blockWarnings(s, study, at('09:00', '2026-12-04'), at(end, '2026-12-04'), now)
    expect(warnings('10:00')).not.toContainEqual({ kind: 'after-deadline' })
    expect(warnings('10:01')).toContainEqual({ kind: 'after-deadline' })
  })

  it('requires explicit confirmation to overlap a hidden commitment and rechecks on the current revision', () => {
    const s = buildDemoSnapshot()
    s.preferences.visibleCalendarIds = []
    const start = at('08:00'), end = at('09:00')
    expect(blockWarnings(s, study, start, end, now)).toContainEqual({ kind: 'overlap', with: [expect.objectContaining({ title: 'Class 1, 2' })] })
    expect(addBlock(study, start, end, 'a', { now })(s).ok).toBe(false)
    const confirmed = addBlock(study, start, end, 'a', { now, acknowledgedRevision: s.revision })
    expect(confirmed(s).ok).toBe(true)
    expect(confirmed({ ...s, revision: s.revision + 1 }).ok).toBe(false)
  })

  it('uses half-open bounds for the same task, excludes the block being moved and releases time on cancel', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push({ taskId: study, id: 'a', start: at('11:00'), end: at('12:00') })
    const invalid = addBlock(study, at('11:59'), at('13:00'), 'b', { now, acknowledgedRevision: s.revision })(s)
    expect(invalid).toMatchObject({ ok: false, error: [{ message: 'This overlaps another block of the same task' }] })
    expect(addBlock(study, at('12:00'), at('13:00'), 'b', { now })(s).ok).toBe(true)
    expect(moveBlock('a', at('11:30'), at('12:30'), { now })(s).ok).toBe(true)
    const cancelled = cancelBlock('a')(s)
    expect(cancelled.ok && taskProgress(cancelled.value, study).remainingMinutes).toBe(taskProgress(s, study).remainingMinutes + 60)
  })

  it('warns for a past start, earliest start and excess duration', () => {
    const s = buildDemoSnapshot()
    const task = must(s.flexibleTasks.find((t) => t.id === study))
    task.earliestStart = at('09:00')
    expect(blockWarnings(s, study, at('06:00'), at('10:00'), now)).toEqual(expect.arrayContaining([
      { kind: 'in-past' }, { kind: 'before-earliest' }, { kind: 'exceeds-duration', overByMinutes: 60 },
    ]))
  })

  it('checks the union of touching task windows with inclusive date bounds, replacing defaults', () => {
    const s = buildDemoSnapshot()
    const task = must(s.flexibleTasks.find((t) => t.id === study))
    task.preferredWindows = [
      { daysOfWeek: [1], startDate: '2026-11-30', endDate: '2026-11-30', startTime: '11:00', endTime: '12:00' },
      { daysOfWeek: [1], endDate: '2026-11-30', startTime: '12:00', endTime: '13:00' },
    ]
    const warning = { kind: 'outside-window' }
    expect(blockWarnings(s, study, at('11:30'), at('13:00'), now)).not.toContainEqual(warning)
    expect(blockWarnings(s, study, at('11:30'), at('13:01'), now)).toContainEqual(warning)
    expect(blockWarnings(s, study, at('12:00', '2026-12-07'), at('13:00', '2026-12-07'), now)).toContainEqual(warning)
  })

  it('honors overnight coverage across a DST transition', () => {
    const s = buildDemoSnapshot()
    s.preferences.schedulingWindows = [
      { daysOfWeek: [6], startTime: '23:00', endTime: '24:00' },
      { daysOfWeek: [0], startTime: '00:00', endTime: '04:00' },
    ]
    const start = at('23:00', '2026-03-07')
    expect(blockWarnings(s, study, start, at('04:00', '2026-03-08'), now)).not.toContainEqual({ kind: 'outside-window' })
    expect(blockWarnings(s, study, start, at('04:01', '2026-03-08'), now)).toContainEqual({ kind: 'outside-window' })
  })

  it('rejects missing or completed tasks, reversed times and duplicate block IDs', () => {
    const s = buildDemoSnapshot()
    expect(addBlock('missing', at('11:00'), at('12:00'), 'a', { now })(s).ok).toBe(false)
    expect(addBlock(study, at('11:00'), at('10:00'), 'a', { now })(s).ok).toBe(false)
    s.taskBlocks.push({ taskId: study, id: 'a', start: at('09:00'), end: at('10:00') })
    expect(addBlock(study, at('11:00'), at('12:00'), 'a', { now })(s).ok).toBe(false)
    must(s.flexibleTasks.find((t) => t.id === study)).completedAt = now
    expect(moveBlock('a', at('11:00'), at('12:00'), { now })(s).ok).toBe(false)
  })
})
