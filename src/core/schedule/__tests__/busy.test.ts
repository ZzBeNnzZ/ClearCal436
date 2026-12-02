import { at, baseSnapshot, makeBlock, makeEvent, makeTask, withItems } from '../../../test/builders'
import { busyIntervals, checkedBusyIntervals } from '../busy'

const range = { start: at('2026-12-01', '00:00'), end: at('2026-12-10', '00:00') }
const ms = (iso: string) => Date.parse(iso)

describe('SPEC §4.2 busy time with block exclusions', () => {
  const s = withItems(baseSnapshot(), {
    tasks: [makeTask('t1'), makeTask('t2')],
    blocks: [
      makeBlock('a', 't1', at('2026-12-02', '09:00'), at('2026-12-02', '10:00')),
      makeBlock('b', 't1', at('2026-12-03', '09:00'), at('2026-12-03', '10:00')),
      makeBlock('c', 't2', at('2026-12-04', '09:00'), at('2026-12-04', '10:00')),
    ],
  })

  it('excludes several specific blocks of several tasks at once', () => {
    const got = busyIntervals(s, range, { excludeBlockIds: new Set(['b', 'c']) })
    expect(got).toEqual([{ start: ms(at('2026-12-02', '09:00')), end: ms(at('2026-12-02', '10:00')) }])
  })

  it('keeps the existing single-block and whole-task exclusions working', () => {
    expect(busyIntervals(s, range, { excludeBlockId: 'a' }).length).toBe(2)
    expect(busyIntervals(s, range, { excludeTaskId: 't1' }).length).toBe(1)
    expect(busyIntervals(s, range).length).toBe(3)
  })
})

describe('AT-40 checked busy time reports truncated recurrence', () => {
  const daily = makeEvent('daily', { start: at('2026-12-01', '10:00'), end: at('2026-12-01', '11:00'), recurrence: { frequency: 'daily', interval: 1 } })
  const s = withItems(baseSnapshot(), { events: [daily, makeEvent('single', { start: at('2026-12-02', '15:00'), end: at('2026-12-02', '16:00') })] })

  it('lists the events whose expansion hit the limit', () => {
    const result = checkedBusyIntervals(s, range, { maxOccurrences: 3 })
    expect(result.truncatedEventIds).toEqual(['daily'])
  })

  it('returns the same intervals as busyIntervals when nothing is truncated', () => {
    const result = checkedBusyIntervals(s, range)
    expect(result.truncatedEventIds).toEqual([])
    expect(result.intervals).toEqual(busyIntervals(s, range))
  })
})
