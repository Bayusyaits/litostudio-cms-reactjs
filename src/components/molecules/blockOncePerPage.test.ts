import { describe, it, expect } from 'vitest'
import { isBlockTaken, withoutDuplicateBlocks } from '../../../../../packages/ui-cms/src/blocks/blockLibrary'

describe('blocks are once per page', () => {
  const page = [{ type: 'testimonials' }, { type: 'heading' }, { type: 'image' }, { type: 'table' }]

  it('refuses a second copy of a section', () => {
    expect(isBlockTaken(page, 'testimonials')).toBe(true)
    expect(isBlockTaken(page, 'hero')).toBe(false)
  })

  it('lets text, media and layout blocks repeat', () => {
    for (const type of ['heading', 'image', 'table']) expect(isBlockTaken(page, type)).toBe(false)
  })
})

describe('opening a page with duplicates', () => {
  it('keeps the first hero and testimonials, and every text block', () => {
    const blocks = ['hero', 'testimonials', 'text', 'hero', 'testimonials', 'text'].map((type, id) => ({ type, id }))
    expect(withoutDuplicateBlocks(blocks).map((b) => b.id)).toEqual([0, 1, 2, 5])
  })
})
