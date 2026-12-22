import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { BusyScope } from '@litostudio/ui-cms'

const form = (busy: boolean) => (
  <BusyScope busy={busy}>
    <input aria-label="email" />
    <button type="button">Google</button>
    <button type="button">Cancel</button>
    <a href="#create" aria-label="create">Create account</a>
  </BusyScope>
)

describe('BusyScope', () => {
  it('switches off every button and input inside while busy, and back on after', () => {
    const { rerender } = render(form(true))
    expect((screen.getByText('Google') as HTMLButtonElement).matches(':disabled')).toBe(true)
    expect((screen.getByText('Cancel') as HTMLButtonElement).matches(':disabled')).toBe(true)
    expect((screen.getByLabelText('email') as HTMLInputElement).matches(':disabled')).toBe(true)
    rerender(form(false))
    expect((screen.getByText('Google') as HTMLButtonElement).matches(':disabled')).toBe(false)
  })

  it('cancels link clicks while busy only', () => {
    const { rerender } = render(form(true))
    expect(fireEvent.click(screen.getByLabelText('create'))).toBe(false) // false = default prevented
    rerender(form(false))
    expect(fireEvent.click(screen.getByLabelText('create'))).toBe(true)
  })
})
