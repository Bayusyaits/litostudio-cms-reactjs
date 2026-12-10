import { describe, it, expect } from 'vitest'
import { nextStep } from './nextStep'

const done = { hasWebsite: true, hasPage: true, hasArticle: true, productsLocked: false }

describe('header next step', () => {
  it('walks onboarding, page, article, product', () => {
    expect(nextStep({ ...done, hasWebsite: false }).label).toBe('Onboarding')
    expect(nextStep({ ...done, hasPage: false }).label).toBe('New Page')
    expect(nextStep({ ...done, hasArticle: false }).label).toBe('New Article')
    expect(nextStep(done).label).toBe('New Product')
  })

  it('stays on articles when the plan has no products', () => {
    expect(nextStep({ ...done, productsLocked: true }).label).toBe('New Article')
  })
})
