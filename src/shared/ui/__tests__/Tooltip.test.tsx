import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Tooltip } from '../Tooltip'

function setup() {
  const user = userEvent.setup()
  render(
    <Tooltip text="Add calendar">
      <button type="button" aria-label="Add calendar">+</button>
    </Tooltip>,
  )
  return { user, button: screen.getByRole('button', { name: 'Add calendar' }) }
}

describe('Tooltip (WCAG 1.4.13)', () => {
  it('shows on hover and hides when the pointer leaves', async () => {
    const { user, button } = setup()
    expect(screen.queryByText('Add calendar', { selector: 'span' })).not.toBeInTheDocument()
    await user.hover(button)
    expect(screen.getByText('Add calendar', { selector: 'span' })).toBeInTheDocument()
    await user.unhover(button)
    expect(screen.queryByText('Add calendar', { selector: 'span' })).not.toBeInTheDocument()
  })

  it('shows on keyboard focus and hides on blur', async () => {
    const { user } = setup()
    await user.tab()
    expect(screen.getByText('Add calendar', { selector: 'span' })).toBeInTheDocument()
    await user.tab()
    expect(screen.queryByText('Add calendar', { selector: 'span' })).not.toBeInTheDocument()
  })

  it('can be dismissed with Escape without moving focus, and returns on the next focus', async () => {
    const { user, button } = setup()
    await user.tab()
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Add calendar', { selector: 'span' })).not.toBeInTheDocument()
    expect(button).toHaveFocus()
    await user.tab()
    await user.tab({ shift: true })
    expect(screen.getByText('Add calendar', { selector: 'span' })).toBeInTheDocument()
  })

  it('stays visible while the pointer moves onto the tooltip itself (hoverable)', async () => {
    const { user, button } = setup()
    await user.hover(button)
    await user.hover(screen.getByText('Add calendar', { selector: 'span' }))
    expect(screen.getByText('Add calendar', { selector: 'span' })).toBeInTheDocument()
  })

  it('does not change the control’s accessible name or add a second announcement', async () => {
    const { user, button } = setup()
    await user.hover(button)
    expect(button).toHaveAccessibleName('Add calendar')
    expect(button).not.toHaveAttribute('aria-describedby')
    expect(screen.getByText('Add calendar', { selector: 'span' })).toHaveAttribute('aria-hidden', 'true')
  })
})
