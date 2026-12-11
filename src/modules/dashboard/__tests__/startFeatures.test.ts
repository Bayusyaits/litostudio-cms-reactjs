import { describe, it, expect } from 'vitest'
import { startFeatures } from '../startFeatures'
import type { MenuNode } from '@/services/menu.service'

const ALL = ['/pages', '/blog', '/gallery', '/media', '/products', '/stories', '/campaigns', '/promotions']
const tree = (...locked: string[]) =>
  [{ children: ALL.map((path) => ({ path, locked: locked.includes(path) })) }] as unknown as MenuNode[]
const keys = (...locked: string[]) => startFeatures(tree(...locked)).map((f) => f.key)

describe('startFeatures', () => {
  it.each([
    ['free', ['/products', '/stories', '/campaigns', '/promotions'], ['page', 'blog', 'gallery', 'publish']],
    ['starter', ['/campaigns', '/promotions'], ['page', 'products', 'stories', 'publish']],
    ['core', ['/promotions'], ['page', 'products', 'campaigns', 'publish']],
    ['business and higher', [], ['page', 'products', 'promotions', 'publish']],
  ])('%s: four unlocked features', (_plan, locked, expected) => {
    expect(keys(...locked)).toEqual(expected)
  })

  it('sends a plan with fixed pages to the page list, not to New Page', () => {
    expect(startFeatures(tree('/products'))[0]!.to).toBe('/pages')
    expect(startFeatures(tree())[0]!.to).toBe('/pages/new')
  })
})
