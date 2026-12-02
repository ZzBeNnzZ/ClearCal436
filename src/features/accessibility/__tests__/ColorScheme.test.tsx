import { screen, waitFor, within } from '@testing-library/react'
import { must } from '../../../test/must'
import { setDeviceDark } from '../../../test/setup'
import { demoRepository, renderApp } from '../../../test/render'

async function openSettings() {
  const repository = await demoRepository()
  const utils = renderApp({ repository, route: '/accessibility' })
  await screen.findByRole('heading', { level: 1, name: 'Accessibility' })
  const group = within(screen.getByRole('group', { name: 'Appearance' }))
  return { repository, group, ...utils }
}

describe('AT-35 dark mode (FR-024)', () => {
  it('starts light and offers Light, Dark and Match my device as radios', async () => {
    const { group } = await openSettings()
    expect(group.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['Light', 'Dark', 'Match my device'])
    expect(group.getByRole('radio', { name: 'Light' })).toBeChecked()
    expect(document.documentElement).not.toHaveAttribute('data-scheme')
  })

  it('applies dark at once, persists it, and announces it', async () => {
    const { repository, group, user } = await openSettings()
    await user.click(group.getByRole('radio', { name: 'Dark' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-scheme', 'dark') })
    expect(must(await repository.load()).preferences.colorScheme).toBe('dark')
    await waitFor(() => { expect(screen.getAllByRole('status').some((el) => el.textContent.includes('Appearance set to Dark'))).toBe(true) })
  })

  it('works by keyboard: arrow keys move through the group', async () => {
    const { group, user } = await openSettings()
    group.getByRole('radio', { name: 'Light' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(group.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-scheme', 'dark') })
  })

  it('Match my device follows the system setting (the test device reports light)', async () => {
    const { repository, group, user } = await openSettings()
    await user.click(group.getByRole('radio', { name: 'Match my device' }))
    await waitFor(async () => { expect(must(await repository.load()).preferences.colorScheme).toBe('system') })
    expect(document.documentElement).not.toHaveAttribute('data-scheme')
  })

  it('Match my device turns dark when the device prefers dark', async () => {
    setDeviceDark(true)
    const { group, user } = await openSettings()
    expect(document.documentElement).not.toHaveAttribute('data-scheme')
    await user.click(group.getByRole('radio', { name: 'Match my device' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-scheme', 'dark') })
  })

  it('high contrast keeps the dark appearance (dark high contrast), and switching it off keeps dark', async () => {
    const { group, user } = await openSettings()
    await user.click(group.getByRole('radio', { name: 'Dark' }))
    await user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-theme', 'high-contrast') })
    expect(document.documentElement).toHaveAttribute('data-scheme', 'dark')
    await user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await waitFor(() => { expect(document.documentElement).not.toHaveAttribute('data-theme') })
    expect(document.documentElement).toHaveAttribute('data-scheme', 'dark')
  })
  it('high contrast stays light with Light', async () => {
    const { user } = await openSettings()
    await user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-theme', 'high-contrast') })
    expect(document.documentElement).not.toHaveAttribute('data-scheme')
  })
  it('high contrast with Match my device follows a dark device', async () => {
    setDeviceDark(true)
    const { group, user } = await openSettings()
    await user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await user.click(group.getByRole('radio', { name: 'Match my device' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-scheme', 'dark') })
    expect(document.documentElement).toHaveAttribute('data-theme', 'high-contrast')
  })
  it('the helper text no longer says high contrast is always light', async () => {
    await openSettings()
    expect(document.body).not.toHaveTextContent(/always light/i)
    expect(screen.getByRole('switch', { name: 'High contrast' })).toHaveAccessibleDescription(/in light or dark/)
  })
  it('uses a lighter custom accent in dark and restores the saved one in light', async () => {
    const { group, user } = await openSettings()
    await user.click(screen.getByText('Colors and categories'))
    const editor = within(screen.getByRole('region', { name: 'Color palette' }))
    await user.click(editor.getByRole('radio', { name: /^Custom/ }))
    const accent = editor.getByRole('textbox', { name: 'App accent color, HEX' })
    await user.clear(accent)
    await user.type(accent, '#003A8C')
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(() => { expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#003A8C') })
    await user.click(group.getByRole('radio', { name: 'Dark' }))
    await waitFor(() => { expect(document.documentElement.style.getPropertyValue('--accent')).not.toBe('#003A8C') })
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('#14151F')
    await user.click(group.getByRole('radio', { name: 'Light' }))
    await waitFor(() => { expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#003A8C') })
  })
})
