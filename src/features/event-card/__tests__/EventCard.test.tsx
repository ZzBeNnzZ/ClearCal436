import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { buildDayAgenda } from '../../../core/agenda/agenda'
import type { AppSnapshot, Density } from '../../../core/model/types'
import { buildDemoSnapshot } from '../../../data/fixtures/demoSchedule'
import { EventCard } from '../EventCard'

function demoWithDetails(): AppSnapshot {
  const s = buildDemoSnapshot()
  return {
    ...s,
    fixedEvents: s.fixedEvents.map((e) =>
      e.id === 'demo-evt-class12' ? { ...e, location: 'Room 120', description: 'Bring laptop', tags: ['course', 'hci', 'extra'], priority: 'high' as const } : e,
    ),
  }
}

function renderCard(density: Density, onOpen = vi.fn()) {
  const s = demoWithDetails()
  const item = buildDayAgenda(s, '2026-11-30').timed[0]
  if (!item) throw new Error('no item')
  const category = s.categories.find((c) => c.id === item.categoryId)
  render(<EventCard item={item} category={category} calendarName="Class" density={density} timeZone="America/Chicago" onOpen={onOpen} />)
  return { onOpen, item }
}

describe('AT-15 / A11Y-008 event card', () => {
  it('has a full spoken name built from its visible text', () => {
    renderCard('minimal')
    expect(screen.getByRole('button', { name: 'Monday November 30, 8:00 – 11:00 AM, Class 1, 2, Class category, High priority' })).toBeInTheDocument()
  })

  it('shows only time, icon and title in Minimal', () => {
    renderCard('minimal')
    expect(screen.queryByText('Room 120')).not.toBeInTheDocument()
    expect(screen.queryByText('Bring laptop')).not.toBeInTheDocument()
  })

  it('adds location and up to two tags in Balanced', () => {
    renderCard('balanced')
    expect(screen.getByText('Room 120')).toBeInTheDocument()
    expect(screen.getByText('course')).toBeInTheDocument()
    expect(screen.getByText('hci')).toBeInTheDocument()
    expect(screen.queryByText('extra')).not.toBeInTheDocument()
    expect(screen.queryByText('Bring laptop')).not.toBeInTheDocument()
  })

  it('shows every field in Detailed', () => {
    renderCard('detailed')
    expect(screen.getByText('Bring laptop')).toBeInTheDocument()
    expect(screen.getByText('High priority')).toBeInTheDocument()
    expect(screen.getByText('Fixed event')).toBeInTheDocument()
    expect(screen.getByText(/Class calendar/)).toBeInTheDocument()
  })

  it('opens the preview when activated', async () => {
    const user = userEvent.setup()
    const { onOpen, item } = renderCard('minimal')
    await user.click(screen.getByRole('button'))
    expect(onOpen).toHaveBeenCalledWith(item, expect.any(HTMLElement))
  })
})
