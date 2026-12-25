import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ConsentCheckbox, ConsentNotice } from '../LegalConsent'

describe('sign-up consent', () => {
  it('starts unticked and names the company and both documents', () => {
    render(<ConsentCheckbox />)
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText(/PT Maria Karya Indonesia \(Lito Studio\)/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Terms of Service' }).getAttribute('href')).toMatch(/\/terms$/)
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toMatch(/\/privacy$/)
  })

  it('opens the documents in a new tab without leaking the opener', () => {
    render(<ConsentCheckbox />)
    for (const name of ['Terms of Service', 'Privacy Policy']) {
      const a = screen.getByRole('link', { name })
      expect(a.getAttribute('target')).toBe('_blank')
      expect(a.getAttribute('rel')).toContain('noopener')
    }
  })

  it('can be ticked by the person, and shows an error when given one', () => {
    render(<ConsentCheckbox error="Please accept the Terms" />)
    const box = screen.getByRole('checkbox') as HTMLInputElement
    fireEvent.click(box)
    expect(box.checked).toBe(true)
    expect(screen.getByRole('alert').textContent).toBe('Please accept the Terms')
  })

  it('sign-in shows a notice with the same documents and no checkbox', () => {
    render(<ConsentNotice />)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy()
  })
})
