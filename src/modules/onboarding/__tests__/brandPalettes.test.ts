import { describe, it, expect } from 'vitest'
import { TONE_PALETTES, TEMPLATE_DEFAULTS, toneForColors, colorRoles, pickTemplateColors, resolveTemplate } from '../brandPalettes'

describe('brandPalettes', () => {
  it('detects a preset tone from its palette and flips to custom on any edit', () => {
    expect(toneForColors(TONE_PALETTES.warm, 'beauty')).toBe('warm')
    expect(toneForColors({ ...TONE_PALETTES.warm, accent: '#123456' }, 'beauty')).toBe('custom')
  })
  it('ignores keys the template does not use', () => {
    // lito has no accent_hover role, so changing it must not break tone detection
    expect(toneForColors({ ...TONE_PALETTES.bold, accent_hover: '#000000' }, 'lito')).toBe('bold')
    expect(toneForColors({ ...TONE_PALETTES.bold, accent_hover: '#000000' }, 'beauty')).toBe('custom')
  })
  it('offers template-specific roles', () => {
    expect(colorRoles('beauty').map((r) => r.key)).toEqual(['accent', 'accent_hover', 'accent_text', 'bg', 'text'])
    expect(colorRoles('fashion').map((r) => r.key)).not.toContain('accent_text')
    expect(colorRoles('lito').map((r) => r.key)).not.toContain('accent_hover')
    expect(resolveTemplate('blank')).toBe('lito')
  })
  it('sends only the template roles, lowercased', () => {
    expect(Object.keys(pickTemplateColors({ ...TEMPLATE_DEFAULTS.fashion, accent: '#ABCDEF' }, 'fashion')).sort())
      .toEqual(['accent', 'accent_hover', 'bg', 'text'])
    expect(pickTemplateColors({ ...TEMPLATE_DEFAULTS.fashion, accent: '#ABCDEF' }, 'fashion').accent).toBe('#abcdef')
  })
})
