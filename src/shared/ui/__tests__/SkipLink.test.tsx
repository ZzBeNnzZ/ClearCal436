import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SkipLink } from '../SkipLink'

describe('AT-26 skip link', () => {
  it('is the first Tab stop and moves focus to main content', async () => {
    const user = userEvent.setup()
    render(
      <>
        <SkipLink targetId="main-content" />
        <nav>
          <a href="/today">Today</a>
        </nav>
        <main id="main-content" tabIndex={-1}>
          <h1>Today</h1>
        </main>
      </>,
    )
    await user.tab()
    const link = screen.getByRole('link', { name: 'Skip to main content' })
    expect(link).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('main')).toHaveFocus()
  })
})
