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

describe('solid category background', () => {
  it('uses the category color as a solid card with readable text, keeping the icon and dashed blocks', () => {
    renderCard('balanced')
    const card = screen.getByRole('button', { name: /Class 1, 2/ }).closest('.event-card') as HTMLElement
    const style = card.getAttribute('style') ?? ''
    expect(style).toContain('--card-bg')
    expect(style).toContain('--card-fg-light: #FFFFFF')
    expect(style).not.toContain('var(--surface-card))')
    expect(card.querySelector('svg')).toBeInTheDocument()
  })
})


describe('compact Month card layout', () => {
  function renderCompact() {
    const s = demoWithDetails()
    const item = buildDayAgenda(s, '2026-11-30').timed[0]
    if (!item) throw new Error('no item')
    const category = s.categories.find((c) => c.id === item.categoryId)
    render(<EventCard item={item} category={category} calendarName="Class" density="detailed" timeZone="America/Chicago" onOpen={vi.fn()} compact />)
  }
  it('puts icon and title on the first row and the time range on a second, smaller row', () => {
    renderCompact()
    const button = screen.getByRole('button', { name: /Class 1, 2/ })
    expect(button).toHaveClass('flex-wrap')
    const time = button.querySelector('time') as HTMLElement
    expect(time).toHaveTextContent('8:00 – 11:00 AM')
    expect(time).toHaveClass('order-last', 'basis-full', 'text-xs')
    expect(button.querySelector('svg')).toHaveClass('shrink-0')
    const title = screen.getByText('Class 1, 2', { selector: 'span.font-medium' })
    expect(title).toHaveClass('min-w-0', 'flex-1', 'truncate')
  })
  it('keeps the spoken name order: day, time, title, category', () => {
    renderCompact()
    expect(screen.getByRole('button', { name: 'Monday November 30, 8:00 – 11:00 AM, Class 1, 2, Class category, High priority' })).toBeInTheDocument()
  })
  it('still hides balanced and detailed extras in compact cards', () => {
    renderCompact()
    expect(screen.queryByText('Room 120')).not.toBeInTheDocument()
  })
})

describe('fixed events and flexible task blocks are visually distinct', () => {
  function block() {
    const s = { ...demoWithDetails(), taskBlocks: [{ id: 'b1', taskId: 'demo-task-study', start: '2026-11-30T19:00:00.000Z', end: '2026-11-30T20:00:00.000Z' }] }
    const item = buildDayAgenda(s, '2026-11-30').timed.find((i) => i.kind === 'block')
    if (!item) throw new Error('no block')
    return { s, item }
  }
  for (const density of ['minimal', 'balanced', 'detailed'] as const) {
    for (const compact of [false, true]) {
      it(`${density}${compact ? ' compact' : ''}: a block has the dashed flexible style and a visible "Flexible task" label; a fixed event does not`, () => {
        const { s, item } = block()
        const fixed = buildDayAgenda(s, '2026-11-30').timed.find((i) => i.kind === 'event')
        if (!fixed) throw new Error('no event')
        const cat = (id: string) => s.categories.find((c) => c.id === id)
        const { unmount } = render(<>
          <EventCard item={item} category={cat(item.categoryId)} calendarName="Homework" density={density} timeZone="America/Chicago" onOpen={vi.fn()} compact={compact} />
          <EventCard item={fixed} category={cat(fixed.categoryId)} calendarName="Class" density={density} timeZone="America/Chicago" onOpen={vi.fn()} compact={compact} />
        </>)
        const [blockCard, fixedCard] = [...document.querySelectorAll('.event-card')] as HTMLElement[]
        expect(blockCard).toHaveClass('event-card--flexible')
        expect(blockCard).not.toHaveClass('border-line')
        expect(fixedCard).not.toHaveClass('event-card--flexible')
        expect(fixedCard).toHaveClass('border-line')
        const label = screen.getByText('Flexible task')
        expect(label).not.toHaveClass('sr-only')
        expect(blockCard).toContainElement(label)
        expect(fixedCard).not.toHaveTextContent('Flexible task')
        unmount()
      })
    }
  }
})

