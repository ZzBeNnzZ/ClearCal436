import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { buildDayAgenda } from '../../../core/agenda/agenda'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { AnnouncerProvider } from '../../../shared/ui/Announcer'
import { AppStoreProvider } from '../../../state/AppStore'
import { ClockProvider } from '../../../state/clock'
import { useAppStore } from '../../../state/hooks'
import { BlockDialog } from '../BlockDialog'

const taskId = 'demo-task-study'
function Opener() {
  const { snapshot } = useAppStore()
  const [open, setOpen] = useState(false)
  if (!snapshot) return null
  const block = snapshot.taskBlocks[0]
  return <>
    <button onClick={() => { setOpen(true) }}>{block ? 'Move' : 'Schedule'}</button>
    {open && <BlockDialog taskId={taskId} {...(block && { blockId: block.id })} onClose={() => { setOpen(false) }} />}
  </>
}
async function setup() {
  const repository = new MemoryRepository({ timeZone: 'America/Chicago', initial: buildDemoSnapshot() })
  render(<AppStoreProvider repository={repository}><ClockProvider now={() => new Date('2026-11-30T13:00:00Z')}><AnnouncerProvider><Opener /></AnnouncerProvider></ClockProvider></AppStoreProvider>)
  const user = userEvent.setup()
  const button = await screen.findByRole('button', { name: 'Schedule' })
  button.focus()
  await user.keyboard('{Enter}')
  return { user, repository }
}
const setTime = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name, { exact: false }), { target: { value } })

describe('AT-14 manual block dialog', () => {
  it('places a block, moves it with a named conflict warning, and cancels without changing storage', async () => {
    const { user, repository } = await setup()
    setTime('Start time', '11:00')
    setTime('End time', '12:00')
    expect(screen.getByText('This block is 1 hour. 2 hours left after it.')).toBeInTheDocument()
    screen.getByRole('button', { name: 'Save block' }).focus()
    await user.keyboard('{Enter}')
    const snapshot = await repository.load()
    expect(snapshot && buildDayAgenda(snapshot, '2026-11-30').timed.some((item) => item.title === 'Study for a test')).toBe(true)
    const move = screen.getByRole('button', { name: 'Move' })
    move.focus()
    await user.keyboard('{Enter}')
    setTime('Start time', '18:00')
    setTime('End time', '19:00')
    const dialog = within(screen.getByRole('dialog', { name: 'Move block' }))
    expect(dialog.getByRole('status')).toHaveTextContent('Overlaps Club Meeting')
    expect(dialog.queryByRole('button', { name: 'Save block' })).not.toBeInTheDocument()
    dialog.getByRole('button', { name: 'Save anyway' }).focus()
    await user.keyboard('{Enter}')
    expect((await repository.load())?.taskBlocks[0]?.start).toBe('2026-12-01T00:00:00.000Z')
    expect(move).toHaveFocus()
    await user.keyboard('{Enter}')
    setTime('End time', '22:00')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect((await repository.load())?.taskBlocks[0]?.end).toBe('2026-12-01T01:00:00.000Z')
  })

  it('keeps reversed time inputs on error and explicitly saves an overnight block outside the default window', async () => {
    const { user, repository } = await setup()
    setTime('Start time', '23:00')
    setTime('End time', '01:00')
    await user.click(screen.getByRole('button', { name: 'Save block' }))
    expect(screen.getByRole('alert', { name: 'Fix 1 problem' })).toHaveFocus()
    await user.click(screen.getByRole('checkbox', { name: 'Ends the next day' }))
    expect(screen.getByText(/Outside.*scheduling hours/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save anyway' }))
    expect((await repository.load())?.taskBlocks[0]?.end).toBe('2026-12-01T07:00:00.000Z')
  })
})
