import { useId, useState, type SyntheticEvent } from 'react'
import { newId } from '../../core/model/ids'
import { addCategory } from '../../core/services/palette'
import { Button } from '../../shared/ui/Button'
import { CategoryIcon } from '../../shared/ui/CategoryIcon'
import { CATEGORY_ICON_OPTIONS } from '../../shared/ui/categoryIcons'
import { Field } from '../../shared/ui/Field'
import { useAnnounce } from '../../shared/ui/useAnnounce'
import { useCommands } from '../../state/hooks'
import { describeFailure } from '../../state/messages'

const input = 'min-h-11 w-full rounded-lg border border-line-control bg-card px-3'
const EMPTY = { name: '', icon: 'Calendar', color: '#526078' }

/** New category with name, icon and a contrast-checked color (FR-017). Typed values stay on errors (A11Y-005). */
export function AddCategoryForm() {
  const { run } = useCommands()
  const announce = useAnnounce()
  const id = useId()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<'name' | 'color', string>>>({})

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    const result = await run(addCategory(form.name, form.icon, form.color, newId()))
    if (!result.ok) {
      if (Array.isArray(result.error)) {
        const next: typeof errors = {}
        for (const issue of result.error) if (issue.path === 'name' || issue.path === 'color') next[issue.path] ??= issue.message
        setErrors(next)
        document.getElementById(next.name ? `${id}-name` : `${id}-color`)?.focus()
      } else {
        announce(describeFailure(result.error), 'assertive')
      }
      return
    }
    announce(`Category ${form.name.trim()} added`)
    setForm(EMPTY)
    setErrors({})
  }

  return (
    <form aria-labelledby={`${id}-heading`} noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-3 rounded-lg border border-line p-3">
      <h4 id={`${id}-heading`} className="font-semibold">Add a category</h4>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Name" required id={`${id}-name`} error={errors.name}>
          {(p) => <input {...p} type="text" value={form.name} onChange={(e) => { setForm((f) => ({ ...f, name: e.target.value })) }} className={input} />}
        </Field>
        <Field label="Icon">
          {(p) => (
            <div className="flex items-center gap-2">
              <select {...p} value={form.icon} onChange={(e) => { setForm((f) => ({ ...f, icon: e.target.value })) }} className={input}>
                {CATEGORY_ICON_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <CategoryIcon name={form.icon} size={22} className="shrink-0" />
            </div>
          )}
        </Field>
        <Field label="Color, HEX" id={`${id}-color`} error={errors.color} hint="For example #526078">
          {(p) => <input {...p} type="text" autoComplete="off" spellCheck={false} value={form.color} onChange={(e) => { setForm((f) => ({ ...f, color: e.target.value })) }} className={input} />}
        </Field>
      </div>
      <Button type="submit" className="self-start">Add category</Button>
    </form>
  )
}
