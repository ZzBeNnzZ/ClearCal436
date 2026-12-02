import { screen, within } from '@testing-library/react'
import { demoRepository, renderApp } from '../../../test/render'

describe('AT-17 legend (FR-016, EVAL-4)', () => {
  it('names every category, item type and priority label in text', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month' })
    await screen.findByRole('heading', { level: 1, name: 'Calendar' })
    const toggle = screen.getByText('Legend: icons, colors and labels')
    await user.click(toggle)
    const legend = screen.getByRole('region', { name: 'Legend' })
    const categories = within(legend).getByRole('list', { name: 'Categories' })
    expect(within(categories).getAllByRole('listitem').map((li) => li.querySelector('[data-category-name]')?.textContent)).toEqual([
      'Class', 'Homework', 'Meetings', 'Personal', 'Exercise', 'Work', 'Other',
    ])
    expect(within(categories).getAllByRole('listitem')[0]).toHaveTextContent('Used by: Class')
    expect(within(categories).getAllByRole('listitem')[6]).toHaveTextContent('Not used by a calendar yet')
    expect(legend.querySelectorAll('svg:not([aria-hidden="true"])')).toHaveLength(0)
    const types = within(legend).getByRole('list', { name: 'Item types' })
    expect(types).toHaveTextContent('Fixed event')
    expect(types).toHaveTextContent('Flexible task')
    const priorities = within(legend).getByRole('list', { name: 'Priority labels' })
    expect(within(priorities).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'High priority', 'Medium priority', 'Low priority', 'Unlisted: no label',
    ])
  })
})

describe('legend disclosure chevron', () => {
  it('points right when collapsed and down when expanded, and keeps the native disclosure', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    const summary = await screen.findByText('Legend: icons, colors and labels')
    const details = summary.closest('details') as HTMLDetailsElement
    expect(summary.tagName).toBe('SUMMARY')
    expect(details.open).toBe(false)
    expect(summary.querySelector('[data-chevron="collapsed"]')).toHaveClass('lucide-chevron-right')
    expect(summary.querySelector('[data-chevron="expanded"]')).toHaveClass('lucide-chevron-down')
    expect(summary.querySelector('[data-chevron="collapsed"]')).toHaveAttribute('aria-hidden', 'true')
    // jsdom does not toggle <details> from the keyboard; the browser does (native summary, covered by e2e).
    await user.click(summary)
    expect(details.open).toBe(true)
    expect(details).toHaveClass('group')
  })
})

describe('legend item-type examples match the cards', () => {
  it('uses the real card classes and a category color, solid for fixed and dashed for flexible', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/calendar/month' })
    await user.click(await screen.findByText('Legend: icons, colors and labels'))
    const legend = screen.getByRole('region', { name: 'Legend' })
    const fixed = legend.querySelector('[data-legend-type="fixed"]') as HTMLElement
    const flexible = legend.querySelector('[data-legend-type="flexible"]') as HTMLElement
    expect(fixed).toHaveClass('event-card', 'border-line')
    expect(fixed).not.toHaveClass('event-card--flexible')
    expect(flexible).toHaveClass('event-card', 'event-card--flexible')
    for (const el of [fixed, flexible]) expect(el.getAttribute('style')).toContain('--card-bg')
    expect(flexible).toHaveTextContent('Flexible task')
    expect(flexible.querySelector('svg')).toHaveClass('lucide-list-todo')
  })
})

