import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { must } from '../../../test/must'
import type { AppSnapshot, FlexibleTask } from '../../model/types'
import { busyIntervals } from '../../schedule/busy'
import { fitsWindows } from '../../schedule/windows'
import { instantFromLocal } from '../../time/dates'
import { overlaps } from '../../time/intervals'
import { suggestPlans, type SuggestedPlan, type SuggestResult } from '../suggest'

const ZONE = 'America/Chicago'
const iso = (date: string, time: string) => instantFromLocal(date, time, ZONE)
const MON_6AM = new Date(iso('2026-11-30', '06:00'))
const STUDY = 'demo-task-study'

function plansOf(result: SuggestResult): SuggestedPlan[] {
  if (result.kind !== 'plans') throw new Error(`Expected plans, got ${result.kind}`)
  return result.plans
}
const span = (plan: SuggestedPlan) => plan.blocks.map((b) => [b.start, b.end])
const block = (date: string, start: string, end: string, endDate = date) => [iso(date, start), iso(endDate, end)]

function withTask(s: AppSnapshot, id: string, patch: Partial<FlexibleTask>): AppSnapshot {
  return { ...s, flexibleTasks: s.flexibleTasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }
}

describe('AT-12 suggestions', () => {
  it('offers three continuous plans for the study task, one per day, each explained', () => {
    const plans = plansOf(suggestPlans(buildDemoSnapshot(), STUDY, MON_6AM))
    expect(plans.map(span)).toEqual([
      [block('2026-11-30', '11:00', '14:00')],
      [block('2026-12-01', '07:00', '10:00')],
      [block('2026-12-02', '11:00', '14:00')],
    ])
    for (const plan of plans) {
      expect(plan.reasonCodes).toEqual(expect.arrayContaining(['continuous', 'no-conflicts', 'before-deadline', 'within-your-hours']))
      expect(plan.totalMinutes).toBe(180)
      expect(plan.relaxed).toBe(false)
      expect(plan.description).toContain('finishes before Friday, Dec 4, 10:00 AM')
    }
    expect(plans[0]?.description).toBe(
      'One 3-hour block on Monday, Nov 30, 11:00 AM – 2:00 PM. Fits your usual hours, has no conflicts, and finishes before Friday, Dec 4, 10:00 AM.',
    )
    expect(plans[0]?.id).toBe(`${STUDY}:${iso('2026-11-30', '11:00')}`)
  })

  it('never writes and is deterministic', () => {
    const s = buildDemoSnapshot()
    const before = structuredClone(s)
    const first = suggestPlans(s, STUDY, MON_6AM)
    expect(s).toEqual(before)
    expect(suggestPlans(s, STUDY, MON_6AM)).toEqual(first)
  })

  it('only suggests feasible blocks', () => {
    const s = buildDemoSnapshot()
    for (const task of s.flexibleTasks) {
      for (const plan of plansOf(suggestPlans(s, task.id, MON_6AM))) {
        for (const b of plan.blocks) {
          expect(Date.parse(b.start)).toBeGreaterThanOrEqual(MON_6AM.getTime())
          expect(Date.parse(b.end)).toBeLessThanOrEqual(Date.parse(task.deadline))
          expect(fitsWindows(s.preferences.schedulingWindows, b.start, b.end, ZONE)).toBe(true)
          const busy = busyIntervals(s, { start: b.start, end: b.end })
          expect(busy.some((i) => overlaps(i, { start: Date.parse(b.start), end: Date.parse(b.end) }))).toBe(false)
        }
      }
    }
  })

  it('still treats hidden calendars as busy', () => {
    const s = buildDemoSnapshot()
    const hidden = { ...s, preferences: { ...s.preferences, visibleCalendarIds: s.preferences.visibleCalendarIds.filter((id) => id !== 'demo-cal-class') } }
    expect(suggestPlans(hidden, STUDY, MON_6AM)).toEqual(suggestPlans(s, STUDY, MON_6AM))
  })

  it('suggests only the remaining minutes and never overlaps the task’s own blocks', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push({ id: 'b1', taskId: STUDY, start: iso('2026-11-30', '11:00'), end: iso('2026-11-30', '12:00') })
    const plans = plansOf(suggestPlans(s, STUDY, MON_6AM))
    expect(plans.every((p) => p.totalMinutes === 120)).toBe(true)
    expect(span(must(plans[0]))).toEqual([block('2026-11-30', '12:00', '14:00')])
  })

  it('reports a fully scheduled task', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push({ id: 'b1', taskId: STUDY, start: iso('2026-11-30', '11:00'), end: iso('2026-11-30', '14:00') })
    expect(suggestPlans(s, STUDY, MON_6AM)).toEqual({ kind: 'already-scheduled' })
  })

  it('shows more distinct plans with an accurate hasMore', () => {
    const s = buildDemoSnapshot()
    const first = suggestPlans(s, STUDY, MON_6AM)
    const more = suggestPlans(s, STUDY, MON_6AM, { offset: 3 })
    expect(first).toMatchObject({ kind: 'plans', hasMore: true })
    expect(plansOf(more).map(span)).toEqual([
      // Friday has only 7–8 AM free before the 10 AM deadline, so later slots on used days follow.
      [block('2026-12-03', '07:00', '10:00')],
      [block('2026-11-30', '14:00', '17:00')],
      [block('2026-12-01', '12:00', '15:00')],
    ])
    const ids = new Set([...plansOf(first), ...plansOf(more)].map((p) => p.id))
    expect(ids.size).toBe(6)
    const last = suggestPlans(s, STUDY, MON_6AM, { offset: 1000 })
    expect(last).toMatchObject({ kind: 'plans', plans: [], hasMore: false })
  })

  it('never suggests a start before now', () => {
    const plans = plansOf(suggestPlans(buildDemoSnapshot(), STUDY, new Date(iso('2026-11-30', '12:10'))))
    expect(plans[0]?.blocks[0]?.start).toBe(iso('2026-11-30', '12:15'))
  })

  it('allows a plan to end exactly at a midnight deadline', () => {
    const s = withTask(buildDemoSnapshot(), 'demo-task-gym', { earliestStart: iso('2026-12-06', '21:00'), deadline: iso('2026-12-06', '24:00') })
    const plans = plansOf(suggestPlans(s, 'demo-task-gym', MON_6AM))
    expect(plans.map(span)).toEqual([[block('2026-12-06', '21:00', '00:00', '2026-12-07')]])
  })

  it('plans for a given duration while ignoring the block being moved', () => {
    const s = buildDemoSnapshot()
    s.taskBlocks.push({ id: 'b1', taskId: STUDY, start: iso('2026-11-30', '11:00'), end: iso('2026-11-30', '14:00') })
    const plans = plansOf(suggestPlans(s, STUDY, MON_6AM, { durationMinutes: 180, excludeBlockId: 'b1' }))
    expect(span(must(plans[0]))).toEqual([block('2026-11-30', '11:00', '14:00')])
  })
})

const MONDAY_GAPS = [
  { daysOfWeek: [1], startTime: '07:00', endTime: '09:00' },
  { daysOfWeek: [1], startTime: '11:00', endTime: '12:00' },
]
function narrowStudy(patch: Partial<FlexibleTask> = {}) {
  return withTask(buildDemoSnapshot(), STUDY, {
    durationMinutes: 120, deadline: iso('2026-11-30', '23:59'), preferredWindows: MONDAY_GAPS, allowSplit: true, ...patch,
  })
}
const minutes = (b: { start: string; end: string }) => (Date.parse(b.end) - Date.parse(b.start)) / 60_000

describe('AT-13 split', () => {
  it('splits into distinct blocks that add up to the exact minutes', () => {
    const plans = plansOf(suggestPlans(narrowStudy(), STUDY, MON_6AM))
    expect(plans.map(span)).toEqual([[block('2026-11-30', '07:00', '08:00'), block('2026-11-30', '11:00', '12:00')]])
    expect(plans[0]).toMatchObject({ totalMinutes: 120, relaxed: false })
    expect(plans[0]?.reasonCodes).toEqual(expect.arrayContaining(['split', 'within-task-hours']))
    expect(plans[0]?.description).toMatch(/^2 blocks, 2 hours total: Monday, Nov 30, 7:00 – 8:00 AM; Monday, Nov 30, 11:00 AM – 12:00 PM\./)
  })

  it('does not split when the task does not allow it', () => {
    const result = suggestPlans(narrowStudy({ allowSplit: false }), STUDY, MON_6AM)
    expect(result).toMatchObject({ kind: 'none', diagnosis: { code: 'no-continuous-slot', availableMinutes: 120, requiredMinutes: 120 } })
  })

  it('reports when the total free time is too short', () => {
    const result = suggestPlans(narrowStudy({ durationMinutes: 180 }), STUDY, MON_6AM)
    expect(result).toMatchObject({ kind: 'none', diagnosis: { code: 'insufficient-total-time', availableMinutes: 120, requiredMinutes: 180 } })
  })

  it('never leaves a non-final block under 30 minutes', () => {
    for (const durationMinutes of [70, 95]) {
      const s = narrowStudy({
        durationMinutes,
        preferredWindows: [
          { daysOfWeek: [1], startTime: '07:00', endTime: '07:45' },
          { daysOfWeek: [1], startTime: '11:00', endTime: '12:00' },
          { daysOfWeek: [1], startTime: '13:00', endTime: '13:40' },
        ],
      })
      const plans = plansOf(suggestPlans(s, STUDY, MON_6AM))
      expect(plans.length).toBeGreaterThan(0)
      for (const plan of plans) {
        expect(plan.blocks.reduce((sum, b) => sum + minutes(b), 0)).toBe(durationMinutes)
        expect(plan.blocks.slice(0, -1).every((b) => minutes(b) >= 30)).toBe(true)
        expect(plan.blocks.every((b, i) => i === 0 || Date.parse(b.start) >= Date.parse(must(plan.blocks[i - 1]).end))).toBe(true)
      }
    }
  })

  it('prefers continuous plans when one exists', () => {
    const s = withTask(buildDemoSnapshot(), STUDY, { allowSplit: true })
    expect(plansOf(suggestPlans(s, STUDY, MON_6AM)).every((p) => p.blocks.length === 1)).toBe(true)
  })

  it('offers fewest blocks, earliest finish and a later-day option without duplicates', () => {
    const s = withTask(buildDemoSnapshot(), STUDY, {
      durationMinutes: 120, allowSplit: true, deadline: iso('2026-12-01', '23:59'),
      preferredWindows: [...MONDAY_GAPS, { daysOfWeek: [2], startTime: '07:00', endTime: '08:00' }, { daysOfWeek: [2], startTime: '12:00', endTime: '13:30' }],
    })
    const plans = plansOf(suggestPlans(s, STUDY, MON_6AM))
    // Ordered by block count, then by when the last block ends.
    expect(plans.map(span)).toEqual([
      // Earliest finish: Monday's two gaps.
      [block('2026-11-30', '07:00', '08:00'), block('2026-11-30', '11:00', '12:00')],
      // From the second day on.
      [block('2026-12-01', '07:00', '08:00'), block('2026-12-01', '12:00', '13:00')],
      // Fewest blocks: the 90-minute Tuesday gap first, topped up from the earliest 60-minute gap.
      [block('2026-11-30', '07:00', '07:30'), block('2026-12-01', '12:00', '13:30')],
    ])
    expect(new Set(plans.map((p) => p.id)).size).toBe(3)
  })
})

function diagnosisOf(result: SuggestResult) {
  if (result.kind !== 'none') throw new Error(`Expected none, got ${result.kind}`)
  return result.diagnosis
}

describe('SPEC §4.4 no-feasible diagnosis and explicit relaxation', () => {
  it('says when the deadline has passed', () => {
    const d = diagnosisOf(suggestPlans(buildDemoSnapshot(), 'demo-task-grocery', new Date(iso('2026-12-02', '09:00'))))
    expect(d).toMatchObject({ code: 'deadline-passed', message: 'The deadline has passed.', suggestions: ['change-deadline', 'schedule-manually'] })
  })

  it('suggests splitting when only shorter stretches are free', () => {
    const d = diagnosisOf(suggestPlans(narrowStudy({ allowSplit: false }), STUDY, MON_6AM))
    expect(d.message).toBe('There’s no single free stretch of 2 hours before Monday, Nov 30, 11:59 PM. Allow splitting to use shorter blocks.')
    expect(d.suggestions).toEqual(['allow-split', 'widen-hours', 'change-deadline', 'schedule-manually'])
  })

  it('says how much time is free when the total is too short', () => {
    const d = diagnosisOf(suggestPlans(narrowStudy({ durationMinutes: 180 }), STUDY, MON_6AM))
    expect(d.message).toBe('Only 2 hours are free before the deadline, but this task needs 3 hours.')
    expect(d.suggestions).toEqual(['widen-hours', 'shorten-duration', 'change-deadline', 'schedule-manually'])
  })

  it('says when the hours are too narrow but other times are free', () => {
    const s = narrowStudy({ preferredWindows: [{ daysOfWeek: [1], startTime: '08:00', endTime: '11:00' }] })
    const d = diagnosisOf(suggestPlans(s, STUDY, MON_6AM))
    expect(d).toMatchObject({ code: 'windows-too-narrow', availableMinutes: 0, suggestions: ['widen-hours', 'change-deadline', 'schedule-manually'] })
    expect(d.message).toBe('Nothing fits inside this task’s hours, but times outside them are free.')
  })

  it('says when nothing at all is free before the deadline', () => {
    const s = withTask(buildDemoSnapshot(), STUDY, { earliestStart: iso('2026-11-30', '08:00'), deadline: iso('2026-11-30', '11:00') })
    const d = diagnosisOf(suggestPlans(s, STUDY, MON_6AM))
    expect(d).toMatchObject({ code: 'no-time-before-deadline', availableMinutes: 0, requiredMinutes: 180, suggestions: ['change-deadline', 'schedule-manually'] })
    expect(d.message).toBe('There’s no free time before Monday, Nov 30, 11:00 AM.')
  })

  it('flags plans outside the usual hours only when the user asks to relax them', () => {
    const s = narrowStudy({ preferredWindows: [{ daysOfWeek: [1], startTime: '08:00', endTime: '11:00' }] })
    const plans = plansOf(suggestPlans(s, STUDY, MON_6AM, { relax: 'whole-day' }))
    expect(plans[0]?.relaxed).toBe(true)
    expect(plans[0]?.reasonCodes).toContain('outside-usual-hours')
    expect(span(must(plans[0]))).toEqual([block('2026-11-30', '06:00', '08:00')])
    expect(plans[0]?.description).toMatch(/^Outside your usual hours: One 2-hour block on Monday, Nov 30, 6:00 – 8:00 AM\./)
    const inside = plansOf(suggestPlans(buildDemoSnapshot(), STUDY, MON_6AM, { relax: 'whole-day' }))
    expect(inside.some((p) => !p.relaxed)).toBe(true)
  })
})
