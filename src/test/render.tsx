import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../app/App'
import type { CalendarRepository } from '../data/repository/CalendarRepository'
import type { Scheduler } from '../features/scheduling'
import { MemoryRepository } from '../data/repository/MemoryRepository'

export const TEST_ZONE = 'America/Chicago'
/** Wed 2026-12-02 09:00 Chicago (Phase 1 default test clock). */
export const TEST_NOW = new Date('2026-12-02T15:00:00.000Z')

export async function demoRepository(): Promise<MemoryRepository> {
  const repository = new MemoryRepository({ timeZone: TEST_ZONE, today: () => '2026-11-30' })
  await repository.reset('demo')
  return repository
}

/** Render the whole app (providers + memory router) at a route. */
export function renderApp(options: { repository: CalendarRepository; route?: string; now?: Date; scheduler?: Scheduler }) {
  const user = userEvent.setup()
  const utils = render(<App repository={options.repository} timeZone={TEST_ZONE} initialEntries={[options.route ?? '/today']} now={() => options.now ?? TEST_NOW} {...(options.scheduler ? { scheduler: options.scheduler } : {})} />)
  return { user, ...utils }
}
