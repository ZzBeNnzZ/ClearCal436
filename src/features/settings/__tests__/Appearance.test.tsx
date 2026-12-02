import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { demoRepository, renderApp } from '../../../test/render'

const root = document.documentElement
const prefs = async (repository: Awaited<ReturnType<typeof demoRepository>>) => (await repository.load())?.preferences

afterEach(() => {
  delete root.dataset.appearance
  delete root.dataset.scheme
  delete root.dataset.contrast
})

describe('FR-017 FR-018 appearance settings', () => {
  it('offers four cards with previews, Light selected by default, and applies nothing special for light', async () => {
    renderApp({ repository: await demoRepository(), route: '/accessibility' })
    const group = await screen.findByRole('group', { name: 'Color theme' })
    for (const name of ['Light', 'Dark', 'Colorblind-friendly', 'Custom']) expect(within(group).getByRole('radio', { name })).toBeInTheDocument()
    expect(within(group).getByRole('radio', { name: 'Light' })).toBeChecked()
    expect(within(group).getByRole('radio', { name: 'Dark' })).toHaveAccessibleDescription(/Dark surfaces/)
    expect(within(group).getByText('Selected')).toBeVisible()
    await waitFor(() => { expect(root.dataset.scheme).toBe('light') })
    expect(root.dataset.contrast).toBeUndefined()
  })

  it('switches the whole app to dark, and persists the choice', async () => {
    const repository = await demoRepository()
    const { user, unmount } = renderApp({ repository, route: '/accessibility' })
    await user.click(await screen.findByRole('radio', { name: 'Dark' }))
    await waitFor(() => { expect(root.dataset.scheme).toBe('dark') })
    expect(root.dataset.appearance).toBe('dark')
    expect((await prefs(repository))?.appearance).toBe('dark')
    unmount()
    delete root.dataset.scheme
    renderApp({ repository, route: '/accessibility' })
    expect(await screen.findByRole('radio', { name: 'Dark' })).toBeChecked()
    await waitFor(() => { expect(root.dataset.scheme).toBe('dark') })
  })

  it('treats colorblind-friendly as a light appearance with its own colors', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/accessibility' })
    await user.click(await screen.findByRole('radio', { name: 'Colorblind-friendly' }))
    await waitFor(() => { expect(root.dataset.appearance).toBe('colorblind') })
    expect(root.dataset.scheme).toBe('light')
  })

  it('high contrast is independent of the appearance and persists', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository, route: '/accessibility' })
    const toggle = await screen.findByRole('checkbox', { name: 'High contrast' })
    for (const name of ['Light', 'Dark', 'Colorblind-friendly', 'Custom']) {
      await user.click(screen.getByRole('radio', { name }))
      if (!(toggle as HTMLInputElement).checked) await user.click(toggle)
      await waitFor(() => { expect(root.dataset.contrast).toBe('high') })
      expect((await prefs(repository))?.highContrast).toBe(true)
      expect(root.dataset.appearance).toBe(name === 'Colorblind-friendly' ? 'colorblind' : name.toLowerCase())
    }
    await user.click(toggle)
    await waitFor(() => { expect(root.dataset.contrast).toBeUndefined() })
    expect((await prefs(repository))?.highContrast).toBe(false)
    expect(root.dataset.appearance).toBe('custom')
  })

  it('works with the keyboard alone: arrows move between cards and Space toggles high contrast', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/accessibility' })
    const light = await screen.findByRole('radio', { name: 'Light' })
    light.focus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
    screen.getByRole('checkbox', { name: 'High contrast' }).focus()
    await user.keyboard('[Space]')
    await waitFor(() => { expect(root.dataset.contrast).toBe('high') })
  })
})

describe('FR-017 custom palette: collapsible rows and explicit save', () => {
  async function openCustom() {
    const repository = await demoRepository()
    const view = renderApp({ repository, route: '/accessibility' })
    await view.user.click(await screen.findByRole('radio', { name: 'Custom' }))
    await screen.findByRole('heading', { name: 'Custom palette' })
    return { repository, ...view }
  }
  const row = (name: string) => screen.getByText(name, { selector: 'summary span' }).closest('details') as HTMLDetailsElement
  const expand = async (user: ReturnType<typeof renderApp>['user'], name: string) => {
    await user.click(within(row(name)).getByText(name, { selector: 'summary span' }))
    expect(row(name).open).toBe(true)
  }
  const hex = (name: string) => screen.getByLabelText(`${name} HEX`, { exact: true })
  const save = () => screen.getByRole('button', { name: 'Save palette' })
  const cancel = () => screen.getByRole('button', { name: 'Cancel' })
  const savedColors = async (repository: Awaited<ReturnType<typeof demoRepository>>) => (await prefs(repository))?.customPalette?.colors ?? {}

  it('shows collapsed rows with icon, name, swatch and HEX, and expands to the inputs and Reset', async () => {
    const { user } = await openCustom()
    for (const name of ['Class', 'Homework', 'Meetings', 'Personal', 'Exercise', 'Work', 'Other']) {
      const details = row(name)
      expect(details.open).toBe(false)
      expect(within(details.querySelector('summary') as HTMLElement).getByText(/^#[0-9A-F]{6}$/)).toBeInTheDocument()
    }
    expect(within(row('Class')).getByText('#2563A9')).toBeInTheDocument()
    await expand(user, 'Class')
    expect(screen.getByLabelText('Class color picker')).toBeVisible()
    expect(hex('Class')).toBeVisible()
    for (const channel of ['Red', 'Green', 'Blue']) expect(screen.getByLabelText(`Class ${channel}`)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Reset Class color' })).toBeVisible()
    expect(within(screen.getByRole('group', { name: 'Base appearance' })).getByRole('radio', { name: 'Light' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Live preview' })).toBeVisible()
    expect(save()).toBeDisabled()
    expect(cancel()).toBeDisabled()
  })

  it('keeps edits as a draft: the preview and row change, the app does not until Save', async () => {
    const { user, repository } = await openCustom()
    await expand(user, 'Class')
    fireEvent.change(hex('Class'), { target: { value: '#aa0000' } })
    expect(within(row('Class').querySelector('summary') as HTMLElement).getByText('#AA0000')).toBeInTheDocument()
    expect(screen.getByLabelText('Class Red')).toHaveValue(170)
    expect(screen.getByRole('heading', { name: 'Live preview (unsaved changes)' })).toBeVisible()
    expect(await savedColors(repository)).toEqual({})
    expect(save()).toBeEnabled()
    await user.click(save())
    await waitFor(async () => { expect(await savedColors(repository)).toEqual({ 'cat-class': '#AA0000' }) })
    expect(await screen.findByText('Custom palette saved')).toBeVisible()
    expect(save()).toBeDisabled()
  })

  it('accepts RGB and the native picker into the draft', async () => {
    const { user, repository } = await openCustom()
    await expand(user, 'Homework')
    fireEvent.change(screen.getByLabelText('Homework Red'), { target: { value: '10' } })
    await expand(user, 'Meetings')
    fireEvent.change(screen.getByLabelText('Meetings color picker'), { target: { value: '#336699' } })
    expect(await savedColors(repository)).toEqual({})
    await user.click(save())
    await waitFor(async () => { expect(await savedColors(repository)).toEqual({ 'cat-homework': '#0A7F5B', 'cat-meetings': '#336699' }) })
  })

  it('disables Save while a color is invalid, with a clear message, and saves nothing', async () => {
    const { user, repository } = await openCustom()
    await expand(user, 'Class')
    fireEvent.change(hex('Class'), { target: { value: '#AA0000' } })
    await expand(user, 'Work')
    fireEvent.change(hex('Work'), { target: { value: '#FFFF99' } })
    expect(await screen.findByText(/too light to see on the light background/)).toHaveAttribute('role', 'alert')
    expect(hex('Work')).toHaveAttribute('aria-invalid', 'true')
    expect(within(row('Work').querySelector('summary') as HTMLElement).getByText('Needs a fix')).toBeInTheDocument()
    expect(save()).toBeDisabled()
    expect(screen.getByText('Fix the highlighted colors before saving.')).toBeVisible()
    fireEvent.change(screen.getByLabelText('Work Red'), { target: { value: '300' } })
    expect(await screen.findByText(/0 to 255/)).toHaveAttribute('role', 'alert')
    fireEvent.change(hex('Work'), { target: { value: 'banana' } })
    expect(await screen.findByText(/#RRGGBB/)).toHaveAttribute('role', 'alert')
    expect(save()).toBeDisabled()
    // Fixing it enables Save again.
    fireEvent.change(hex('Work'), { target: { value: '#006600' } })
    expect(save()).toBeEnabled()
    expect(await savedColors(repository)).toEqual({})
  })

  it('Cancel discards every unsaved change, including invalid input', async () => {
    const { user, repository } = await openCustom()
    await expand(user, 'Class')
    fireEvent.change(hex('Class'), { target: { value: '#AA0000' } })
    await user.click(save())
    await waitFor(async () => { expect(await savedColors(repository)).toEqual({ 'cat-class': '#AA0000' }) })
    fireEvent.change(hex('Class'), { target: { value: '#00AA00' } })
    await expand(user, 'Work')
    fireEvent.change(hex('Work'), { target: { value: 'nope' } })
    await user.click(cancel())
    expect(hex('Class')).toHaveValue('#AA0000')
    expect(hex('Work')).toHaveValue('#526078')
    expect(screen.queryByText(/#RRGGBB/)).toBeNull()
    expect(save()).toBeDisabled()
    expect(await savedColors(repository)).toEqual({ 'cat-class': '#AA0000' })
  })

  it('reset of one color and of the whole palette stay drafts until saved', async () => {
    const { user, repository } = await openCustom()
    await expand(user, 'Class')
    fireEvent.change(hex('Class'), { target: { value: '#AA0000' } })
    await expand(user, 'Work')
    fireEvent.change(hex('Work'), { target: { value: '#006600' } })
    await user.click(save())
    await waitFor(async () => { expect(Object.keys(await savedColors(repository))).toHaveLength(2) })

    await user.click(screen.getByRole('button', { name: 'Reset Class color' }))
    expect(hex('Class')).toHaveValue('#2563A9')
    expect(Object.keys(await savedColors(repository))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Reset custom palette' }))
    expect(hex('Work')).toHaveValue('#526078')
    expect(Object.keys(await savedColors(repository))).toHaveLength(2)
    await user.click(save())
    await waitFor(async () => { expect(await savedColors(repository)).toEqual({}) })
  })

  it('the base change is a draft too, and the app switches to dark only after Save', async () => {
    const { user, repository } = await openCustom()
    await user.click(within(screen.getByRole('group', { name: 'Base appearance' })).getByRole('radio', { name: 'Dark' }))
    expect(root.dataset.scheme).toBe('light')
    expect((await prefs(repository))?.customPalette).toBeUndefined()
    await user.click(save())
    await waitFor(() => { expect(root.dataset.scheme).toBe('dark') })
    expect((await prefs(repository))?.customPalette).toEqual({ base: 'dark', colors: {} })
  })

  it('keeps saved custom colors while another appearance is chosen', async () => {
    const { user, repository } = await openCustom()
    await expand(user, 'Class')
    fireEvent.change(hex('Class'), { target: { value: '#AA0000' } })
    await user.click(save())
    await waitFor(async () => { expect(await savedColors(repository)).toEqual({ 'cat-class': '#AA0000' }) })
    const cards = within(screen.getByRole('group', { name: 'Color theme' }))
    await user.click(cards.getByRole('radio', { name: 'Dark' }))
    await user.click(cards.getByRole('radio', { name: 'Colorblind-friendly' }))
    await user.click(cards.getByRole('radio', { name: 'Custom' }))
    expect(within((await screen.findByText('Class', { selector: 'summary span' })).closest('summary') as HTMLElement).getByText('#AA0000')).toBeInTheDocument()
    expect(await savedColors(repository)).toEqual({ 'cat-class': '#AA0000' })
  })
})

describe('Accessibility and Settings are separate pages', () => {
  it('the header Accessibility link opens the Accessibility page with the appearance controls', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/today' })
    await user.click(await screen.findByRole('link', { name: 'Accessibility settings' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Accessibility' })).toBeVisible()
    expect(screen.getByRole('group', { name: 'Color theme' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'High contrast' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Week starts on' })).toBeNull()
  })

  it('Settings keeps calendar, scheduling hours and reset, and links to Accessibility', async () => {
    const { user } = renderApp({ repository: await demoRepository(), route: '/settings' })
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    expect(screen.getByRole('group', { name: 'Week starts on' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Color theme' })).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Open Accessibility' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Accessibility' })).toBeVisible()
  })
})
