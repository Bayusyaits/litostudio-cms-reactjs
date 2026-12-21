// @vitest-environment jsdom
// The cost price field on the Pricing step: optional, typed as a number, never mixed up with the selling price.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { PricingForm } from '../components/PricingForm'

const base = { price: '150000', compareAtPrice: '', currency: 'IDR', isFeatured: false, preOrder: false, daysToShip: '' }

describe('PricingForm cost price', () => {
  it('shows the stored cost, says it is private, and reports edits under its own key', () => {
    const onChange = vi.fn()
    render(<PricingForm values={{ ...base, costPrice: '90000' }} onChange={onChange} />)
    const field = screen.getByLabelText('Cost price') as HTMLInputElement
    expect(field.value).toBe('90000')
    expect(field.min).toBe('0')
    expect(screen.getByText(/Customers never see it/)).toBeTruthy()
    fireEvent.change(field, { target: { value: '95000' } })
    expect(onChange).toHaveBeenCalledWith('costPrice', '95000')
    expect(onChange).not.toHaveBeenCalledWith('price', expect.anything())
  })

  it('is empty when no cost was entered, and clearing it reports an empty string', () => {
    const onChange = vi.fn()
    render(<PricingForm values={{ ...base, costPrice: '5' }} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Cost price'), { target: { value: '' } })
    expect(onChange).toHaveBeenCalledWith('costPrice', '')
    cleanup()
    render(<PricingForm values={base} onChange={onChange} />)
    expect((screen.getByLabelText('Cost price') as HTMLInputElement).value).toBe('')
  })
})
