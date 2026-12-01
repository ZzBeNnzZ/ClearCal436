import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { buildDayAgenda } from '../../../core/agenda/agenda'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { MemoryRepository } from '../../../data/repository/MemoryRepository'
import { AnnouncerProvider } from '../../../shared/ui/Announcer'
import { ToastProvider } from '../../../shared/ui/Toast'
import { AppStoreProvider } from '../../../state/AppStore'
import { ClockProvider } from '../../../state/clock'
import { useAppStore } from '../../../state/hooks'
import type { ReactNode } from 'react'
import { setViewportNarrow } from '../../../test/setup'
import { EventEditorProvider } from '../../event-editor'
import { PreviewPanel, PreviewProvider } from '../PreviewProvider'
import { usePreview } from '../usePreview'

const demo = buildDemoSnapshot()
const item = buildDayAgenda(demo, '2026-11-30').timed[0]

/** The app only renders the shell once the workspace is loaded (WorkspaceGate); mirror that here. */
function WhenReady({ children }: { children: ReactNode }) {
  return useAppStore().status === 'ready' ? <>{children}</> : null
}

function Opener() {
  const { open } = usePreview()
  return (
    <button
      type="button"
      onClick={(e) => {
        if (item) open(item, e.currentTarget)
      }}
    >
      Open class
    </button>
  )
}

async function setup(wide: boolean) {
  setViewportNarrow(!wide)
  const repo = new MemoryRepository({ timeZone: 'America/Chicago', initial: demo })
  render(
    <ClockProvider now={() => new Date('2026-12-02T15:00:00.000Z')}>
      <AnnouncerProvider>
        <ToastProvider>
        <AppStoreProvider repository={repo}>
          <WhenReady>
          <EventEditorProvider>
            <PreviewProvider>
              <main>
                <h1>Today</h1>
                <Opener />
              </main>
              <PreviewPanel />
            </PreviewProvider>
          </EventEditorProvider>
          </WhenReady>
        </AppStoreProvider>
        </ToastProvider>
      </AnnouncerProvider>
    </ClockProvider>,
  )
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Open class' }))
  return user
}

describe('event preview', () => {
  it('shows details in an aside on wide screens and returns focus on Escape', async () => {
    const user = await setup(true)
    const aside = screen.getByRole('complementary', { name: 'Event details' })
    expect(aside).toHaveTextContent('Class 1, 2')
    expect(aside).toHaveTextContent('Repeats weekly on Mon, Wed, Fri')
    expect(screen.getByRole('heading', { name: 'Class 1, 2' })).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: 'Event details' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open class' })).toHaveFocus()
  })

  it('uses a dialog on narrow screens', async () => {
    const user = await setup(false)
    expect(screen.getByRole('dialog', { name: 'Class 1, 2' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close Class 1, 2' }))
    expect(screen.getByRole('button', { name: 'Open class' })).toHaveFocus()
  })
})

describe('AT-09 block preview', () => {
  it('shows current progress and restores a canceled block with Undo', async () => {
    const { renderApp } = await import('../../../test/render')
    const s = buildDemoSnapshot()
    s.taskBlocks = [
      { id: 'early', taskId: 'demo-task-study', start: '2026-12-02T19:00:00.000Z', end: '2026-12-02T20:00:00.000Z' },
      { id: 'late', taskId: 'demo-task-study', start: '2026-12-03T19:00:00.000Z', end: '2026-12-03T20:00:00.000Z' },
    ]
    const repository = new MemoryRepository({ initial: s, timeZone: 'America/Chicago' })
    const { user } = renderApp({ repository, route: '/today?date=2026-12-02' })
    const card = await screen.findByRole('button', { name: /Study for a test.*flexible task block/i })
    card.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByText('Due Fri, Dec 4 at 10:00 AM')).toBeVisible()
    expect(screen.getByText('2 of 3 hours scheduled')).toBeVisible()
    expect(screen.getByText('1 hour left')).toBeVisible()
    expect(screen.getByText('Partly scheduled')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Move block' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Open task' })).toBeVisible()
    screen.getByRole('button', { name: 'Cancel block' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('button', { name: /Study for a test.*flexible task block/i })).not.toBeInTheDocument()
    screen.getByRole('button', { name: 'Undo' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('button', { name: /Study for a test.*flexible task block/i })).toBeInTheDocument()
  })
})
