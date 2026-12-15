import { describe, it, expect } from 'vitest'
import { addonPriceText } from './addonPrice'

const paid = { slug: 'multi_language', tier: 'marketplace' as const }
const catalog = { currency: 'IDR' as const, items: [{ key: 'multi_language', name: 'Multi language', category: null, billing_model: 'recurring' as const, monthly: 20_000, yearly: 200_000, setup_fee: 0 }] }

describe('add-on card price', () => {
  it('shows the published price', () => {
    expect(addonPriceText(paid, null, catalog)).toBe('Rp 20.000 / month or Rp 200.000 / year')
  })
  it('does not ask money for what is free or included', () => {
    expect(addonPriceText({ slug: 'search', tier: 'builtin' }, null, catalog)).toBe('Free')
    expect(addonPriceText(paid, { from_plan: true }, { currency: 'IDR', items: [] })).toBe('Included in your plan')
  })
  it('never invents a missing price', () => {
    expect(addonPriceText(paid, null, { currency: 'IDR', items: [] })).toBe('Price not set yet')
    expect(addonPriceText(paid, null, undefined)).toBeNull()
  })
})
