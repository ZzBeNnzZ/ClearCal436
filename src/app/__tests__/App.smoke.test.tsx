import { render, screen } from '@testing-library/react'
import { MemoryRepository } from '../../data/repository/MemoryRepository'
import { App } from '../App'

describe('AT-01 app smoke', () => {
  it('renders a ClearCal page heading', async () => {
    render(<App repository={new MemoryRepository({ timeZone: 'UTC', today: () => '2026-11-30' })} timeZone="UTC" initialEntries={['/']} />)
    expect(await screen.findByRole('heading', { level: 1, name: /clearcal/i })).toBeInTheDocument()
  })
})
