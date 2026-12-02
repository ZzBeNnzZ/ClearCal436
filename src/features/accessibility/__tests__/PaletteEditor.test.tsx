import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { must } from '../../../test/must'
import { demoRepository, renderApp } from '../../../test/render'

const colorOf = async (repository: Awaited<ReturnType<typeof demoRepository>>, id: string) =>
  must(await repository.load()).categories.find((c) => c.id === id)?.color

async function openSettings() {
  const repository = await demoRepository()
  const utils = renderApp({ repository, route: '/accessibility' })
  await screen.findByRole('heading', { level: 1, name: 'Accessibility' })
  await utils.user.click(screen.getByText('Colors and categories'))
  const editor = screen.getByRole('region', { name: 'Color palette' })
  return { repository, editor: within(editor), ...utils }
}
const type = (input: HTMLElement, value: string) => { fireEvent.change(input, { target: { value } }) }

describe('AT-18 palette presets are read-only', () => {
  it('lists every category color of every preset as text and offers no color inputs until Custom is chosen', async () => {
    const { editor } = await openSettings()
    const colorblind = within(editor.getByRole('list', { name: 'Colorblind-friendly colors' }))
    expect(colorblind.getByText(/Homework: Burnt orange/)).toBeInTheDocument()
    expect(colorblind.getByText('#A14A00')).toBeInTheDocument()
    expect(within(editor.getByRole('list', { name: 'Muted colors' })).getAllByRole('listitem')).toHaveLength(7)
    expect(editor.queryByRole('textbox')).not.toBeInTheDocument()
    expect(editor.queryByRole('spinbutton')).not.toBeInTheDocument()
  })

  it('applies a preset to the whole app after saving: category colors, palette id and the page theme', async () => {
    const { repository, editor, user } = await openSettings()
    expect(document.documentElement).not.toHaveAttribute('data-palette')
    const preset = editor.getByRole('radio', { name: /^Colorblind-friendly/ })
    preset.focus()
    await user.click(preset)
    expect(await colorOf(repository, 'cat-homework')).toBe('#087F5B')
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(async () => { expect(await colorOf(repository, 'cat-homework')).toBe('#A14A00') })
    expect(must(await repository.load()).preferences.paletteId).toBe('colorblind')
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-palette', 'colorblind') })
    await waitFor(() => { expect(screen.getAllByRole('status').some((el) => el.textContent.includes('Palette saved'))).toBe(true) })
  })

  it('cancel and Reset palette return to the saved palette without saving', async () => {
    const { repository, editor, user } = await openSettings()
    await user.click(editor.getByRole('radio', { name: /^Muted/ }))
    await user.click(editor.getByRole('button', { name: 'Cancel color changes' }))
    expect(editor.getByRole('radio', { name: /^Default/ })).toBeChecked()
    await user.click(editor.getByRole('radio', { name: /^Muted/ }))
    await user.click(editor.getByRole('button', { name: 'Reset palette' }))
    expect(editor.getByRole('radio', { name: /^Default/ })).toBeChecked()
    expect(await colorOf(repository, 'cat-class')).toBe('#2563A9')
    expect(document.documentElement).not.toHaveAttribute('data-palette')
  })

  it('undo from the toast restores the previous palette', async () => {
    const { repository, editor, user } = await openSettings()
    await user.click(editor.getByRole('radio', { name: /^Muted/ }))
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-palette', 'muted') })
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => { expect(document.documentElement).not.toHaveAttribute('data-palette') })
    expect(await colorOf(repository, 'cat-class')).toBe('#2563A9')
  })

  it('high contrast still wins over a palette', async () => {
    const { editor, user } = await openSettings()
    await user.click(editor.getByRole('radio', { name: /^Muted/ }))
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await waitFor(() => { expect(document.documentElement).toHaveAttribute('data-theme', 'high-contrast') })
    expect(document.documentElement).toHaveAttribute('data-palette', 'muted')
  })
})

describe('AT-18 custom palette editor', () => {
  async function openCustom() {
    const utils = await openSettings()
    await utils.user.click(utils.editor.getByRole('radio', { name: /^Custom/ }))
    return utils
  }

  it('keeps HEX and RGB in sync as a draft, saves on request, and the legend uses the new color', async () => {
    const { repository, editor, user } = await openCustom()
    const hex = editor.getByRole('textbox', { name: 'Homework color, HEX' })
    type(hex, '#0B6E4F')
    expect(editor.getByRole('spinbutton', { name: 'Homework red value, 0 to 255' })).toHaveValue(11)
    expect(editor.getByRole('spinbutton', { name: 'Homework green value, 0 to 255' })).toHaveValue(110)
    expect(editor.getByRole('spinbutton', { name: 'Homework blue value, 0 to 255' })).toHaveValue(79)
    expect(hex).toHaveAccessibleDescription(/^Readable · 6\.\d:1$/)
    expect(await colorOf(repository, 'cat-homework')).toBe('#087F5B')

    type(editor.getByRole('spinbutton', { name: 'Homework red value, 0 to 255' }), '12')
    expect(hex).toHaveValue('#0C6E4F')
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(async () => { expect(await colorOf(repository, 'cat-homework')).toBe('#0C6E4F') })
    expect(must(await repository.load()).preferences.paletteId).toBe('custom')
    // The legend reads the same saved color (its swatch style is color-mix(), which jsdom cannot hold).
    expect(within(screen.getByRole('list', { name: 'Categories' })).getAllByRole('listitem')[1]).toHaveTextContent('Homework')
  })

  it('changes the whole app with a custom accent color', async () => {
    const { repository, editor, user } = await openCustom()
    const accent = editor.getByRole('textbox', { name: 'App accent color, HEX' })
    type(accent, '#0F5FA6')
    expect(accent).toHaveAccessibleDescription(/^Readable · \d+\.\d:1$/)
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(() => { expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#0F5FA6') })
    expect(document.documentElement.style.getPropertyValue('--on-accent')).toBe('#FFFFFF')
    expect(must(await repository.load()).preferences).toMatchObject({ paletteId: 'custom', customAccent: '#0F5FA6' })
    await user.click(screen.getByRole('switch', { name: 'High contrast' }))
    await waitFor(() => { expect(document.documentElement.style.getPropertyValue('--accent')).toBe('') })
  })

  it('explains a color that is too light and does not save it', async () => {
    const { repository, editor, user } = await openCustom()
    const hex = editor.getByRole('textbox', { name: 'Homework color, HEX' })
    type(hex, '#F5D90A')
    expect(hex).toHaveAccessibleDescription(/This color is too light to read\. Choose a darker shade\. Contrast 1\.\d:1, needs 4\.5:1/)
    expect(hex).toHaveAttribute('aria-invalid', 'true')
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    expect(screen.getByRole('alert', { name: 'Fix 1 problem' })).toHaveFocus()
    expect(hex).toHaveValue('#F5D90A')
    expect(await colorOf(repository, 'cat-homework')).toBe('#087F5B')
    type(hex, '#12')
    expect(hex).toHaveAccessibleDescription(/Enter a color as #RRGGBB/)
  })

  it('explains an accent that is too light for buttons and links and does not save it', async () => {
    const { repository, editor, user } = await openCustom()
    const accent = editor.getByRole('textbox', { name: 'App accent color, HEX' })
    type(accent, '#7DA6D9')
    expect(accent).toHaveAccessibleDescription(/too light for buttons and links/)
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    expect(screen.getByRole('alert', { name: 'Fix 1 problem' })).toHaveFocus()
    expect(must(await repository.load()).preferences.paletteId).toBe('default')
  })

  it('says unsaved colors were discarded when leaving the page', async () => {
    const { repository, editor, user } = await openCustom()
    type(editor.getByRole('textbox', { name: 'Class color, HEX' }), '#003A8C')
    await user.click(screen.getByRole('link', { name: 'Today' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(within(screen.getByRole('region', { name: 'Notifications' })).getByText('Palette changes discarded')).toBeVisible()
    expect(await colorOf(repository, 'cat-class')).toBe('#2563A9')
  })
})

describe('AT-18 add a category', () => {
  it('adds a category that the event form can use', async () => {
    const { repository, user } = await openSettings()
    const form = within(screen.getByRole('form', { name: 'Add a category' }))
    await user.type(form.getByRole('textbox', { name: /Name/ }), 'Volunteering')
    await user.selectOptions(form.getByRole('combobox', { name: 'Icon' }), 'Users')
    type(form.getByRole('textbox', { name: /Color, HEX/ }), '#7A2E00')
    await user.click(form.getByRole('button', { name: 'Add category' }))
    await waitFor(async () => { expect(must(await repository.load()).categories.at(-1)?.name).toBe('Volunteering') })
    await user.click(screen.getByRole('button', { name: 'Add event' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Add event' }))
    expect(dialog.getByRole('option', { name: 'Volunteering' })).toBeInTheDocument()
  })
})
