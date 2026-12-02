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
