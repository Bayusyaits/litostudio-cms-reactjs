import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { InlineCell, INLINE_SAVE_DELAY_MS } from '../InlineCell'

const setup = (props: Partial<React.ComponentProps<typeof InlineCell>> = {}) => {
  const onSave = vi.fn().mockResolvedValue(undefined)
  render(<InlineCell label="Price" value={100} type="number" min={0} onSave={onSave} {...props} />)
  return { onSave, input: screen.getByLabelText('Price') as HTMLInputElement }
}

describe('InlineCell', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('saves 2 seconds after the last key, once', async () => {
    const { onSave, input } = setup()
    fireEvent.change(input, { target: { value: '150' } })
    fireEvent.change(input, { target: { value: '1500' } })
    await act(async () => { vi.advanceTimersByTime(INLINE_SAVE_DELAY_MS - 1) })
    expect(onSave).not.toHaveBeenCalled()
    await act(async () => { vi.advanceTimersByTime(1) })
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith(1500)
  })

  it('saves at once when the cell loses focus, and not again after the timer', async () => {
    const { onSave, input } = setup()
    fireEvent.change(input, { target: { value: '200' } })
    await act(async () => { fireEvent.blur(input) })
    await act(async () => { vi.advanceTimersByTime(INLINE_SAVE_DELAY_MS * 2) })
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith(200)
  })

  it('does not save an unchanged or invalid value, and puts the old value back', async () => {
    const { onSave, input } = setup()
    await act(async () => { fireEvent.blur(input) })
    fireEvent.change(input, { target: { value: '-5' } })
    await act(async () => { fireEvent.blur(input) })
    expect(onSave).not.toHaveBeenCalled()
    expect(input.value).toBe('100')
  })

  it('Escape drops the edit', async () => {
    const { onSave, input } = setup()
    fireEvent.change(input, { target: { value: '999' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    await act(async () => { vi.advanceTimersByTime(INLINE_SAVE_DELAY_MS * 2) })
    expect(onSave).not.toHaveBeenCalled()
    expect(input.value).toBe('100')
  })

  it('a failed save puts the old value back and shows it was not saved', async () => {
    const onSave = vi.fn().mockRejectedValue(new Error('nope'))
    render(<InlineCell label="Name" value="Old" required onSave={onSave} />)
    const input = screen.getByLabelText('Name') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'New' } })
    await act(async () => { fireEvent.blur(input) })
    expect(input.value).toBe('Old')
    expect(screen.getByLabelText('Not saved')).toBeTruthy()
  })

  it('a required text cell cannot be emptied', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<InlineCell label="Name" value="Old" required onSave={onSave} />)
    const input = screen.getByLabelText('Name') as HTMLInputElement
    fireEvent.change(input, { target: { value: '  ' } })
    await act(async () => { fireEvent.blur(input) })
    expect(onSave).not.toHaveBeenCalled()
    expect(input.value).toBe('Old')
  })

  it('a price reads as currency when idle and as a grouped number while editing', async () => {
    const { onSave, input } = setup({ value: 150000, currency: 'IDR' })
    expect(input.value).toMatch(/^Rp\s?150\.000$/)
    fireEvent.focus(input)
    expect(input.value).toBe('150.000')
    fireEvent.change(input, { target: { value: '1.500.0' } })
    expect(input.value).toBe('15.000')
    fireEvent.change(input, { target: { value: '2.500.000' } })
    expect(input.value).toBe('2.500.000')
    await act(async () => { fireEvent.blur(input) })
    expect(onSave).toHaveBeenCalledWith(2500000)
    expect(input.value).toMatch(/^Rp\s?2\.500\.000$/)
  })
})
