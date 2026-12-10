import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { TagInput } from '../TagInput'

const save = vi.fn()
vi.mock('../TaxonomySuggestions', async (orig) => ({
  ...(await orig<object>()),
  useTaxonomyOptions: () => ({ options: [{ name: 'Raja Ampat', general: true }], save, }),
}))

describe('TagInput with the tag library', () => {
  beforeEach(() => { cleanup(); save.mockClear() })
  const setup = (onChange = vi.fn()) => {
    render(<TagInput value={[]} onChange={onChange} suggestTags />)
    return { onChange, input: screen.getByRole('textbox') }
  }

  it('a comma adds the tag to the content only', () => {
    const { onChange, input } = setup()
    fireEvent.change(input, { target: { value: 'New Spot' } })
    fireEvent.keyDown(input, { key: ',' })
    expect(onChange).toHaveBeenCalledWith(['new-spot'])
    expect(save).not.toHaveBeenCalled()
  })

  it('the dropdown Save row keeps a new tag in the list and adds it', () => {
    const { onChange, input } = setup()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: 'New Spot' } })
    fireEvent.mouseDown(screen.getByRole('button', { name: /Save “New Spot”/ }))
    expect(save).toHaveBeenCalledWith('New Spot')
    expect(onChange).toHaveBeenCalledWith(['new-spot'])
  })

  it('suggests existing tags and offers no Save for them', () => {
    const { input } = setup()
    fireEvent.focus(input)
    expect(screen.getByText('General')).toBeTruthy()
    fireEvent.change(input, { target: { value: 'raja ampat' } })
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull()
  })

  it('Tab takes the only matching suggestion, not the half-typed text', () => {
    const { onChange, input } = setup()
    fireEvent.change(input, { target: { value: 'raj' } })
    fireEvent.keyDown(input, { key: 'Tab' })
    fireEvent.blur(input)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(['raja-ampat'])
  })
})
