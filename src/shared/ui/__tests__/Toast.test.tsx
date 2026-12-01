import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { tabTo } from '../../../test/keyboard'
import { AnnouncerProvider } from '../Announcer'
import { ToastProvider } from '../Toast'
import { useToast } from '../useToast'

function Trigger({ onUndo }: { onUndo: () => void }) {
  const toast = useToast()
  return (
    <button type="button" onClick={() => { toast({ message: 'Deleted Class 1, 2', actionLabel: 'Undo', onAction: onUndo }) }}>
      Delete
    </button>
  )
}

function setup() {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime.bind(vi) })
  const onUndo = vi.fn()
  render(
    <AnnouncerProvider>
      <ToastProvider>
        <main>
          <Trigger onUndo={onUndo} />
        </main>
      </ToastProvider>
    </AnnouncerProvider>,
  )
  return { user, onUndo }
}

describe('FR-022 undo toast', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('does not steal focus when shown', async () => {
    const { user } = setup()
    const trigger = screen.getByRole('button', { name: 'Delete' })
    await user.click(trigger)
    expect(screen.getByText('Deleted Class 1, 2')).toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('offers a keyboard-reachable Undo action', async () => {
    const { user, onUndo } = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const undo = await tabTo(user, /^Undo$/)
    await user.keyboard('{Enter}')
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(undo).not.toBeInTheDocument()
  })

  it('stays at least 10 seconds, then disappears', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    act(() => {
      vi.advanceTimersByTime(9_000)
    })
    expect(screen.getByText('Deleted Class 1, 2')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1_100)
    })
    expect(screen.queryByText('Deleted Class 1, 2')).not.toBeInTheDocument()
  })

  it('pauses while it has keyboard focus', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await tabTo(user, /^Undo$/)
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(screen.getByText('Deleted Class 1, 2')).toBeInTheDocument()
  })

  it('can be dismissed by keyboard', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await tabTo(user, /Dismiss/)
    await user.keyboard('{Enter}')
    expect(screen.queryByText('Deleted Class 1, 2')).not.toBeInTheDocument()
  })
})
