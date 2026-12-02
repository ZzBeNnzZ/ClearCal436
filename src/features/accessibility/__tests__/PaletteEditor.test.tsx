import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { must } from '../../../test/must'
import { demoRepository, renderApp } from '../../../test/render'

const colorOf = async (repository: Awaited<ReturnType<typeof demoRepository>>, id: string) =>
  must(await repository.load()).categories.find((c) => c.id === id)?.color

async function openSettings() {
  const repository = await demoRepository()
  const utils = renderApp({ repository, route: '/settings' })
  await screen.findByRole('heading', { level: 1, name: 'Settings' })
  await utils.user.click(screen.getByText('Colors and categories'))
  const editor = screen.getByRole('region', { name: 'Color palette' })
  return { repository, editor: within(editor), ...utils }
}
const type = (input: HTMLElement, value: string) => { fireEvent.change(input, { target: { value } }) }

describe('AT-18 palette editor', () => {
  it('keeps HEX and RGB in sync as a draft, saves on request, and the legend uses the new color', async () => {
    const { repository, editor, user } = await openSettings()
    const hex = editor.getByRole('textbox', { name: 'Homework color, HEX' })
    type(hex, '#0B6E4F')
    expect(editor.getByRole('spinbutton', { name: 'Homework red value, 0 to 255' })).toHaveValue(11)
    expect(editor.getByRole('spinbutton', { name: 'Homework green value, 0 to 255' })).toHaveValue(110)
    expect(editor.getByRole('spinbutton', { name: 'Homework blue value, 0 to 255' })).toHaveValue(79)
    expect(hex).toHaveAccessibleDescription(/^Readable · 6\.\d:1$/)
    expect(editor.getByRole('radio', { name: /Custom/ })).toBeChecked()
    expect(await colorOf(repository, 'cat-homework')).toBe('#087F5B')

    type(editor.getByRole('spinbutton', { name: 'Homework red value, 0 to 255' }), '12')
    expect(hex).toHaveValue('#0C6E4F')
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(async () => { expect(await colorOf(repository, 'cat-homework')).toBe('#0C6E4F') })
    expect(must(await repository.load()).preferences.paletteId).toBe('custom')
    const legendRow = within(screen.getByRole('list', { name: 'Categories' })).getAllByRole('listitem')[1]
    expect(must(legendRow).querySelector('[aria-hidden="true"]')).toHaveStyle({ background: '#0C6E4F' })
  })

  it('cancel restores every saved color, including after Reset palette', async () => {
    const { repository, editor, user } = await openSettings()
    type(editor.getByRole('textbox', { name: 'Class color, HEX' }), '#003A8C')
    await user.click(editor.getByRole('button', { name: 'Reset palette' }))
    expect(editor.getByRole('textbox', { name: 'Class color, HEX' })).toHaveValue('#2563A9')
    type(editor.getByRole('textbox', { name: 'Work color, HEX' }), '#1F2937')
    await user.click(editor.getByRole('button', { name: 'Cancel color changes' }))
    expect(editor.getByRole('textbox', { name: 'Work color, HEX' })).toHaveValue('#526078')
    expect(editor.getByRole('radio', { name: /^Default/ })).toBeChecked()
    expect(await colorOf(repository, 'cat-work')).toBe('#526078')
  })

  it('explains a color that is too light and does not save it', async () => {
    const { repository, editor, user } = await openSettings()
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

  it('applies the colorblind-friendly preset everywhere after saving', async () => {
    const { repository, editor, user } = await openSettings()
    const preset = editor.getByRole('radio', { name: /^Colorblind-friendly/ })
    preset.focus()
    await user.click(preset)
    expect(editor.getByRole('textbox', { name: 'Homework color, HEX' })).toHaveValue('#A14A00')
    await user.click(editor.getByRole('button', { name: 'Save colors' }))
    await waitFor(async () => { expect(await colorOf(repository, 'cat-homework')).toBe('#A14A00') })
    expect(must(await repository.load()).preferences.paletteId).toBe('colorblind')
    await waitFor(() => { expect(screen.getAllByRole('status').some((el) => el.textContent.includes('Palette saved'))).toBe(true) })
  })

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

  it('says unsaved colors were discarded when leaving the page', async () => {
    const { repository, editor, user } = await openSettings()
    type(editor.getByRole('textbox', { name: 'Class color, HEX' }), '#003A8C')
    await user.click(screen.getByRole('link', { name: 'Today' }))
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    expect(within(screen.getByRole('region', { name: 'Notifications' })).getByText('Palette changes discarded')).toBeVisible()
    expect(await colorOf(repository, 'cat-class')).toBe('#2563A9')
  })
})
