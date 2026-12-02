import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ActionMenu } from '../ActionMenu'

function setup() {
  const user = userEvent.setup()
  const onEdit = vi.fn()
  const onDelete = vi.fn()
  render(
    <div>
      <button type="button">Before</button>
      <ActionMenu
        label="Actions for Class"
        items={[
          { label: 'Edit calendar', onSelect: onEdit },
          { label: 'Delete calendar', onSelect: onDelete, tone: 'danger' },
        ]}
      />
      <button type="button">After</button>
    </div>,
  )
  const trigger = screen.getByRole('button', { name: 'Actions for Class' })
  return { user, trigger, onEdit, onDelete }
}

describe('ActionMenu (menu button pattern)', () => {
  it('is a closed menu button with the right attributes', () => {
    const { trigger } = setup()
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('opens with Enter on the first item and names the menu', async () => {
    const { user, trigger } = setup()
    trigger.focus()
    await user.keyboard('{Enter}')
    const menu = screen.getByRole('menu', { name: 'Actions for Class' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(trigger).toHaveAttribute('aria-controls', menu.id)
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Edit calendar' })).toHaveFocus()
    })
    expect(screen.getAllByRole('menuitem')).toHaveLength(2)
  })

  it('opens with ArrowDown on the first item and ArrowUp on the last, and opens with Space and a click', async () => {
    const { user, trigger } = setup()
    trigger.focus()
    await user.keyboard('{ArrowUp}')
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Delete calendar' })).toHaveFocus()
    })
    await user.keyboard('{Escape}')
    await user.keyboard('{ArrowDown}')
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Edit calendar' })).toHaveFocus()
    })
    await user.keyboard('{Escape}')
    await user.keyboard(' ')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(trigger)
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('moves with arrows (wrapping), Home and End', async () => {
    const { user, trigger } = setup()
    trigger.focus()
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(screen.getByRole('menuitem', { name: 'Edit calendar' })).toHaveFocus()
    })
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Delete calendar' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Edit calendar' })).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Delete calendar' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(screen.getByRole('menuitem', { name: 'Edit calendar' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('menuitem', { name: 'Delete calendar' })).toHaveFocus()
  })

  it('closes with Escape and returns focus to the trigger', async () => {
    const { user, trigger } = setup()
    trigger.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes when Tab moves focus out of the menu, without trapping focus', async () => {
    const { user, trigger } = setup()
    trigger.focus()
    await user.keyboard('{Enter}')
    await user.tab()
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes on an outside click without stealing focus', async () => {
    const { user, trigger } = setup()
    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Before' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus()
  })

  it('runs the chosen action after closing and returning focus to the trigger', async () => {
    const { user, trigger, onEdit, onDelete } = setup()
    trigger.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{ArrowDown}{Enter}')
    await waitFor(() => {
      expect(onDelete).toHaveBeenCalledTimes(1)
    })
    expect(onEdit).not.toHaveBeenCalled()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
  })

  it('runs the action on a mouse click too', async () => {
    const { user, trigger, onEdit } = setup()
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Edit calendar' }))
    await waitFor(() => {
      expect(onEdit).toHaveBeenCalledTimes(1)
    })
  })
})
