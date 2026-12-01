import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { tabTo } from '../../../test/keyboard'
import { demoRepository, renderApp } from '../../../test/render'

describe('AT-08 flexible task editor', () => {
  it('keeps shared fields when switching type and saves a three-hour unscheduled task by keyboard', async () => {
    const repository = await demoRepository()
    const { user } = renderApp({ repository })
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await tabTo(user, /^Add event$/)
    await user.keyboard('{Enter}')
    await tabTo(user, /^Title/)
    await user.keyboard('Prepare notes')
    await tabTo(user, /^Fixed event$/)
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Flexible task' })).toBeChecked()
    expect(screen.getByRole('textbox', { name: /Title/ })).toHaveValue('Prepare notes')
    await tabTo(user, /^Hours/)
    await user.keyboard('{Control>}a{/Control}3')
    await tabTo(user, /^Save task$/)
    await user.keyboard('{Enter}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    const saved = await repository.load()
    const task = saved?.flexibleTasks.find((t) => t.title === 'Prepare notes')
    expect(task).toMatchObject({ durationMinutes: 180, deadline: '2026-12-03T23:00:00.000Z' })
    expect(saved?.taskBlocks.some((b) => b.taskId === task?.id)).toBe(false)
  })

  it('focuses the summary for an invalid duration and keeps typed input', async () => {
    const { user } = renderApp({ repository: await demoRepository() })
    await user.click(await screen.findByRole('button', { name: 'Add event' }))
    await user.click(screen.getByRole('radio', { name: 'Flexible task' }))
    await user.type(screen.getByRole('textbox', { name: /Title/ }), 'Prepare notes')
    fireEvent.change(screen.getByRole('spinbutton', { name: /Hours/ }), { target: { value: '0' } })
    await user.click(screen.getByRole('button', { name: 'Save task' }))
    const summary = screen.getByRole('alert', { name: /Fix 1 problem/ })
    expect(summary).toHaveFocus()
    expect(within(summary).getByRole('link')).toHaveTextContent('Enter a duration of at least 1 minute')
    expect(screen.getByRole('textbox', { name: /Title/ })).toHaveValue('Prepare notes')
  })

  it('reviews preselected blocks, flags deadline conflicts, cancels without writes, then applies a shorter duration', async () => {
    const repository = await demoRepository()
    const snapshot = await repository.load()
    if (!snapshot) throw new Error('Missing fixture')
    const blocks = [
      { id: 'a', taskId: 'demo-task-study', start: '2026-12-03T15:00:00.000Z', end: '2026-12-03T16:00:00.000Z' },
      { id: 'b', taskId: 'demo-task-study', start: '2026-12-04T15:00:00.000Z', end: '2026-12-04T16:00:00.000Z' },
    ]
    const before = await repository.commit({ ...snapshot, taskBlocks: blocks }, snapshot.revision)
    const { user } = renderApp({ repository, route: '/tasks' })
    const row = (await screen.findByRole('heading', { name: 'Study for a test' })).closest('li')
    if (!row) throw new Error('Task row missing')
    const edit = within(row).getByRole('button', { name: 'Edit' })
    await user.click(edit)
    fireEvent.change(screen.getByLabelText(/Deadline time/), { target: { value: '09:00' } })
    await user.click(screen.getByRole('button', { name: 'Save task' }))
    const review = screen.getByRole('group', { name: 'Which blocks should stay?' })
    expect(within(review).getAllByRole('checkbox').every((b) => (b as HTMLInputElement).checked)).toBe(true)
    expect(within(review).getByText(/after the new deadline/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await repository.load()).toEqual(before)
    await user.click(edit)
    fireEvent.change(screen.getByRole('spinbutton', { name: /Hours/ }), { target: { value: '1' } })
    await user.click(screen.getByRole('button', { name: 'Save task' }))
    expect(screen.getByRole('button', { name: 'Save task' })).toBeDisabled()
    await user.click(screen.getByRole('checkbox', { name: /Fri, Dec 4/ }))
    expect(screen.getByText('Keeping 60 of 60 minutes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save task' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    const after = await repository.load()
    expect(after?.taskBlocks).toEqual([blocks[0]])
    expect(after?.flexibleTasks.find((t) => t.id === 'demo-task-study')?.durationMinutes).toBe(60)
  })
})
