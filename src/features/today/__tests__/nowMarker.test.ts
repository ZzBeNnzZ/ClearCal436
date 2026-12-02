import { placeNow } from '../components/nowMarker'

const t = (hhmm: string) => `2026-11-30T${hhmm}:00.000Z`
const ms = (hhmm: string) => Date.parse(t(hhmm))
const items = [
  { id: 'a', start: t('13:00'), end: t('15:00') },
  { id: 'b', start: t('14:00'), end: t('16:00') },
  { id: 'c', start: t('18:00'), end: t('19:00') },
]
const gaps = [{ start: t('16:00'), end: t('18:00') }]

describe('Now marker placement', () => {
  it('sits inside an event in progress (the reported 2:48 PM inside 1–3 PM case)', () => {
    expect(placeNow(ms('13:30'), items, gaps)).toEqual({ kind: 'item', id: 'a', alsoInProgress: 0 })
  })
  it('uses the earliest of overlapping events and counts the others', () => {
    expect(placeNow(ms('14:48'), items, gaps)).toEqual({ kind: 'item', id: 'a', alsoInProgress: 1 })
  })
  it('treats the start as inside and the end as outside', () => {
    expect(placeNow(ms('13:00'), items, gaps)).toEqual({ kind: 'item', id: 'a', alsoInProgress: 0 })
    expect(placeNow(ms('15:00'), items, gaps)).toEqual({ kind: 'item', id: 'b', alsoInProgress: 0 })
    expect(placeNow(ms('16:00'), items, gaps)).toEqual({ kind: 'gap', start: t('16:00') })
    expect(placeNow(ms('18:00'), items, gaps)).toEqual({ kind: 'item', id: 'c', alsoInProgress: 0 })
  })
  it('sits inside the free-time row that contains now', () => {
    expect(placeNow(ms('17:10'), items, gaps)).toEqual({ kind: 'gap', start: t('16:00') })
  })
  it('is its own row outside every item and free time (for example before the scheduling hours)', () => {
    expect(placeNow(ms('06:00'), items, gaps)).toEqual({ kind: 'row' })
    expect(placeNow(ms('23:30'), items, gaps)).toEqual({ kind: 'row' })
    expect(placeNow(ms('12:00'), [], [])).toEqual({ kind: 'row' })
  })
})
