import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DateNavigator } from '../DateNavigator'

function setup(atToday = false) {
  const handlers = { onPrevious: vi.fn(), onNext: vi.fn(), onToday: vi.fn(), onPick: vi.fn() }
  render(<DateNavigator unit="day" label="Wednesday, December 2" date="2026-12-02" atToday={atToday} {...handlers} />)
  return handlers
}

describe('DateNavigator', () => {
  it('names the step buttons by unit', async () => {
    const user = userEvent.setup()
    const h = setup()
    await user.click(screen.getByRole('button', { name: 'Next day' }))
    await user.click(screen.getByRole('button', { name: 'Previous day' }))
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(h.onNext).toHaveBeenCalledTimes(1)
    expect(h.onPrevious).toHaveBeenCalledTimes(1)
    expect(h.onToday).toHaveBeenCalledTimes(1)
  })

  it('disables Today when already showing today', () => {
    setup(true)
    expect(screen.getByRole('button', { name: 'Today' })).toBeDisabled()
  })

  it('jumps to a chosen date and ignores incomplete input', () => {
    const h = setup()
    // user-event cannot type into <input type="date"> in jsdom; fire the change the browser would.
    const input = screen.getByLabelText('Go to date')
    fireEvent.change(input, { target: { value: '2026-12-25' } })
    expect(h.onPick).toHaveBeenLastCalledWith('2026-12-25')
    fireEvent.change(input, { target: { value: '' } })
    expect(h.onPick).toHaveBeenCalledTimes(1)
  })

  it('announces the current period politely', () => {
    setup()
    expect(screen.getByText('Wednesday, December 2')).toHaveAttribute('aria-live', 'polite')
  })
  it('groups extra actions to the right of the date picker', () => {
    render(
      <DateNavigator unit="day" label="Wednesday, December 2" date="2026-12-02" atToday={false} onPrevious={vi.fn()} onNext={vi.fn()} onToday={vi.fn()} onPick={vi.fn()}
        actions={<button type="button">Extra</button>} />,
    )
    const picker = screen.getByLabelText('Go to date')
    const extra = screen.getByRole('button', { name: 'Extra' })
    expect(picker.compareDocumentPosition(extra) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(picker.closest('div')?.parentElement).toBe(extra.parentElement)
  })
})
