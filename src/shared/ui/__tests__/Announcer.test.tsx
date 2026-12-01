import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AnnouncerProvider } from '../Announcer'
import { useAnnounce } from '../useAnnounce'

function Buttons() {
  const announce = useAnnounce()
  return (
    <>
      <button type="button" onClick={() => { announce('Saved') }}>
        Save
      </button>
      <button type="button" onClick={() => { announce('Could not save', 'assertive') }}>
        Fail
      </button>
    </>
  )
}

describe('A11Y-005 live announcer', () => {
  it('announces status messages politely', async () => {
    const user = userEvent.setup()
    render(
      <AnnouncerProvider>
        <Buttons />
      </AnnouncerProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Saved')
    })
  })

  it('announces blocking errors assertively', async () => {
    const user = userEvent.setup()
    render(
      <AnnouncerProvider>
        <Buttons />
      </AnnouncerProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Fail' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Could not save')
    })
  })

  it('re-announces the same message', async () => {
    const user = userEvent.setup()
    render(
      <AnnouncerProvider>
        <Buttons />
      </AnnouncerProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Saved')
    })
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('status')).toHaveTextContent('')
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Saved')
    })
  })
})
