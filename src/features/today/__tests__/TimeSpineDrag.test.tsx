import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { at, baseSnapshot, clock, makeEvent, withItems } from '../../../test/builders'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { demoRepository, renderApp, TEST_ZONE } from '../../../test/render'

const MON = '2026-11-30'
const MON_6AM = clock(MON, '06:00')
/** A minimal DataTransfer: jsdom has none. */
const dataTransfer = () => {
  const data = new Map<string, string>()
  return { setData: (k: string, v: string) => data.set(k, v), getData: (k: string) => data.get(k) ?? '', effectAllowed: 'all', dropEffect: 'none' }
}
const spine = () => screen.getByRole('list', { name: /^Schedule for/ })
const rowOf = (name: RegExp) => within(spine()).getByRole('button', { name }).closest('li[draggable]') as HTMLElement

async function drag(from: HTMLElement, to: HTMLElement) {
  const dt = dataTransfer()
  fireEvent.dragStart(from, { dataTransfer: dt })
  fireEvent.dragOver(to, { dataTransfer: dt })
  fireEvent.drop(to, { dataTransfer: dt })
  fireEvent.dragEnd(from, { dataTransfer: dt })
  await Promise.resolve()
}

describe('Today drag and drop', () => {
  it('shows drop targets with previewed times while dragging, and moves one occurrence with Undo', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, now: MON_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    const source = rowOf(/Club Meeting/)
    expect(source).toHaveAttribute('draggable', 'true')
    const dt = dataTransfer()
    fireEvent.dragStart(source, { dataTransfer: dt })
    const targets = await screen.findByRole('list', { name: 'Drop targets between 11:00 AM – 6:00 PM' })
    const first = within(targets).getAllByRole('listitem')[0] as HTMLElement
    expect(first).toHaveTextContent('11:00 AM – 1:00 PM') // the 2-hour meeting keeps its length
    expect(screen.getByText(/Moving Club Meeting \(6:00 – 8:00 PM\)/)).toBeVisible()
    fireEvent.dragOver(first, { dataTransfer: dt })
    expect(first).toHaveTextContent('Drop: 11:00 AM – 1:00 PM')
    fireEvent.drop(first, { dataTransfer: dt })
    fireEvent.dragEnd(source, { dataTransfer: dt })
    expect(await screen.findByText('Moved Club Meeting to 11:00 AM – 1:00 PM')).toBeVisible()
    await waitFor(async () => { expect((await repository.load())?.recurrenceExceptions).toHaveLength(1) })
    const saved = await repository.load()
    expect(saved?.fixedEvents.find((e) => e.id === 'demo-evt-club')?.span).toMatchObject({ start: '2026-12-01T00:00:00.000Z' })
    expect(screen.queryByRole('list', { name: /^Drop targets/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(async () => { expect((await repository.load())?.recurrenceExceptions).toEqual([]) })
  })

  it('refuses a drop outside the targets with a clear message and changes nothing', async () => {
    const repository = await demoRepository()
    renderApp({ repository, now: MON_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    const before = await repository.load()
    await drag(rowOf(/Club Meeting/), rowOf(/Job/))
    expect(await screen.findByText(/^Can't move here: drop it on one of the highlighted free times\./)).toHaveAttribute('role', 'alert')
    expect(await repository.load()).toEqual(before)
  })

  it('keeps keyboard editing as the alternative to dragging', async () => {
    renderApp({ repository: await demoRepository(), now: MON_6AM })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    // Every card is still a button that opens the details dialog with Edit (keyboard alternative to dragging).
    const button = within(spine()).getByRole('button', { name: /Club Meeting/ })
    button.focus()
    fireEvent.click(button)
    expect(await screen.findByRole('dialog', { name: 'Club Meeting' })).toBeInTheDocument()
  })
})

describe('Today Now marker', () => {
  const snapshot = () =>
    withItems(baseSnapshot(), {
      events: [
        makeEvent('a', { title: 'Seminar', start: at(MON, '13:00'), end: at(MON, '15:00') }),
        makeEvent('b', { title: 'Office hours', start: at(MON, '14:00'), end: at(MON, '16:00') }),
      ],
    })
  const renderAt = async (time: string) => {
    const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => MON, initial: snapshot() })
    renderApp({ repository, now: clock(MON, time) })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    return within(spine())
  }
  const rowWithNow = (list: { getByText: (m: RegExp) => HTMLElement }) => list.getByText(/^Now ·/).closest('li') as HTMLElement

  it('at 2:48 PM sits inside the 1–3 PM event, not after it, and mentions the overlapping one', async () => {
    const list = await renderAt('14:48')
    const row = rowWithNow(list)
    expect(within(row).getByRole('button', { name: /Seminar/ })).toBeInTheDocument()
    expect(row).toHaveTextContent('Now · 2:48 PM· in progress (and 1 more at the same time)')
  })
  it('at the end boundary moves to the next running event, then into free time', async () => {
    let list = await renderAt('15:00')
    expect(within(rowWithNow(list)).getByRole('button', { name: /Office hours/ })).toBeInTheDocument()
    document.body.innerHTML = ''
    list = await renderAt('16:30')
    expect(rowWithNow(list)).toHaveTextContent(/^Free · 4:00 PM – 12:00 AM/)
  })
  it('is its own row before the scheduling hours, and absent on other dates', async () => {
    const list = await renderAt('06:00')
    expect(rowWithNow(list)).toHaveTextContent(/^Now · 6:00 AM$/)
    fireEvent.click(screen.getByRole('button', { name: 'Next day' }))
    await screen.findByRole('heading', { level: 1, name: 'Tuesday, December 1' })
    expect(screen.queryByText(/^Now ·/)).not.toBeInTheDocument()
  })
})
