import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '../app/App'
import type { CalendarRepository } from '../data/repository/CalendarRepository'
import { MemoryRepository } from '../data/repository/MemoryRepository'

export const TEST_ZONE = 'America/Chicago'

export async function demoRepository(): Promise<MemoryRepository> {
  const repository = new MemoryRepository({ timeZone: TEST_ZONE })
  await repository.reset('demo')
  return repository
}

/** Render the whole app (providers + memory router) at a route. */
export function renderApp(options: { repository: CalendarRepository; route?: string }) {
  const user = userEvent.setup()
  const utils = render(<App repository={options.repository} timeZone={TEST_ZONE} initialEntries={[options.route ?? '/today']} />)
  return { user, ...utils }
}
