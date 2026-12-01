import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog } from '../ConfirmDialog'

function renderConfirm() {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <ConfirmDialog
      open
      title="Reset to empty?"
      message="This removes all events and tasks from this browser."
      confirmLabel="Reset to empty"
      destructive
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  )
  return { onConfirm, onCancel }
}

describe('AT-23 confirm dialog', () => {
  it('starts with focus on Cancel so Enter never destroys data by accident', async () => {
    const user = userEvent.setup()
    const { onConfirm, onCancel } = renderConfirm()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('confirms only from the explicit confirm button', async () => {
    const user = userEvent.setup()
    const { onConfirm } = renderConfirm()
    await user.click(screen.getByRole('button', { name: 'Reset to empty' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('treats Escape as cancel', async () => {
    const user = userEvent.setup()
    const { onCancel, onConfirm } = renderConfirm()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('is an alert dialog with its message as description', () => {
    renderConfirm()
    expect(screen.getByRole('alertdialog', { name: 'Reset to empty?' })).toHaveAccessibleDescription(
      'This removes all events and tasks from this browser.',
    )
  })
})
