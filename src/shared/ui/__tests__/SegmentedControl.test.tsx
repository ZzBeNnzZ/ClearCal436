import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { SegmentedControl } from '../SegmentedControl'

type D = 'minimal' | 'balanced' | 'detailed'

function Harness({ onChange }: { onChange: (v: D) => void }) {
  const [value, setValue] = useState<D>('minimal')
  return (
    <SegmentedControl<D>
      legend="Information density"
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
      options={[
        { value: 'minimal', label: 'Minimal' },
        { value: 'balanced', label: 'Balanced' },
        { value: 'detailed', label: 'Detailed' },
      ]}
    />
  )
}

describe('AT-25 segmented control keyboard', () => {
  it('is a group named by its legend with the current option checked', () => {
    render(<Harness onChange={vi.fn()} />)
    expect(screen.getByRole('group', { name: 'Information density' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Minimal' })).toBeChecked()
  })

  it('moves the selection with arrow keys', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.tab()
    expect(screen.getByRole('radio', { name: 'Minimal' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: 'Balanced' })).toBeChecked()
    expect(onChange).toHaveBeenLastCalledWith('balanced')
  })

  it('puts only the checked option in the Tab order', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Harness onChange={vi.fn()} />
        <button type="button">After</button>
      </>,
    )
    await user.tab()
    await user.tab()
    expect(screen.getByRole('button', { name: 'After' })).toHaveFocus()
  })
})
