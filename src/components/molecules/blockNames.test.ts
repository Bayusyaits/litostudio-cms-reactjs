import { describe, it, expect } from 'vitest'
import { BLOCK_LIBRARY } from '../../../../../packages/ui-cms/src/blocks/blockLibrary'

describe('block names', () => {
  it.each(['lito', 'fashion', 'beauty'] as const)('are unique in the %s list', (template) => {
    const names = BLOCK_LIBRARY.filter((b) => !b.templateScope || b.templateScope.includes(template)).map((b) => b.label)
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([])
  })
})
