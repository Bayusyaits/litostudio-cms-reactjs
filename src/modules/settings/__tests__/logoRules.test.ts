import { describe, it, expect } from 'vitest'
import { logoShapeProblem } from '../../../../../../packages/ui-cms/src/chrome/logoRules'

describe('logoShapeProblem', () => {
  it('accepts square and horizontal logos', () => {
    expect(logoShapeProblem(200, 200)).toBeNull()
    expect(logoShapeProblem(600, 120)).toBeNull()
  })
  it('rejects tiny, tall and ribbon-shaped images', () => {
    expect(logoShapeProblem(16, 16)).toMatch(/too small/)
    expect(logoShapeProblem(200, 600)).toMatch(/too tall/)
    expect(logoShapeProblem(1000, 80)).toMatch(/too wide/)
  })
})
