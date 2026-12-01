import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Dialog } from '../Dialog'

function Harness({ removeOpenerOnOpen = false }: { removeOpenerOnOpen?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <main>
      <h1>Today</h1>
      {!(removeOpenerOnOpen && open) && (
        <button
          type="button"
          onClick={() => {
            setOpen(true)
          }}
        >
          Open settings
        </button>
      )}
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false)
        }}
        title="Settings" description="Change how ClearCal looks.">
        <label>
          Name <input />
        </label>
        <button type="button">Save</button>
      </Dialog>
    </main>
  )
}

describe('AT-26 dialog focus', () => {
  it('is named by its title and moves focus inside when opened', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open settings' }))
    const dialog = screen.getByRole('dialog', { name: 'Settings' })
    expect(dialog).toHaveAccessibleDescription('Change how ClearCal looks.')
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus()
  })

  it('closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open settings' })
    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('closes from its labelled Close button', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open settings' }))
    await user.click(screen.getByRole('button', { name: 'Close Settings' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open settings' }))
    const input = screen.getByRole('textbox', { name: 'Name' })
    const save = screen.getByRole('button', { name: 'Save' })
    const close = screen.getByRole('button', { name: 'Close Settings' })
    await user.tab()
    expect(save).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
    await user.tab()
    expect(input).toHaveFocus()
    await user.tab({ shift: true })
    expect(close).toHaveFocus()
  })

  it('focuses the page heading when the opener no longer exists', async () => {
    const user = userEvent.setup()
    render(<Harness removeOpenerOnOpen />)
    await user.click(screen.getByRole('button', { name: 'Open settings' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('heading', { name: 'Today' })).toHaveFocus()
  })
})
