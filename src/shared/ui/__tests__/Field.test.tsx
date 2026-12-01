import { render, screen } from '@testing-library/react'
import { Field } from '../Field'

describe('A11Y-005 field', () => {
  it('labels the control and marks required fields in text', () => {
    render(<Field label="Title" required>{(props) => <input {...props} />}</Field>)
    const input = screen.getByRole('textbox', { name: /Title/ })
    expect(input).toBeRequired()
    expect(screen.getByText('(required)')).toBeInTheDocument()
  })

  it('connects hint and error text and flags the control as invalid', () => {
    render(
      <Field label="Duration in minutes" hint="For example, 90" error="Enter a duration of at least 1 minute">
        {(props) => <input {...props} />}
      </Field>,
    )
    const input = screen.getByRole('textbox', { name: 'Duration in minutes' })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('For example, 90 Error: Enter a duration of at least 1 minute')
  })

  it('is not invalid without an error', () => {
    render(<Field label="Location">{(props) => <input {...props} />}</Field>)
    expect(screen.getByRole('textbox', { name: 'Location' })).not.toHaveAttribute('aria-invalid')
  })
})
