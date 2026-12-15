import { describe, it, expect, vi } from 'vitest'
import { siteWideFieldsFor, saveSiteExtra, themeService } from '@litostudio/ui-cms'

vi.mock('@/stores/auth.store', () => ({}))

describe('site-wide fields on blocks', () => {
  it('changes only the touched keys, keeping the rest of the site content', async () => {
    vi.spyOn(themeService, 'getSiteTheme').mockResolvedValue({ extra_settings: { theme_colors: { bg: '#fff' }, stats: { founded: '2015' } } } as never)
    const update = vi.spyOn(themeService, 'updateSiteTheme').mockResolvedValue({} as never)
    await saveSiteExtra('s1', [{ path: ['stats', 'cities'], value: 'Bali' }])
    expect(update).toHaveBeenCalledWith('s1', { extra_settings: { theme_colors: { bg: '#fff' }, stats: { founded: '2015', cities: 'Bali' } } })
  })
  it('offers each field on the block that shows it, per template', () => {
    expect(siteWideFieldsFor('brand_story', 'fashion').map((f) => f.path.join('.'))).toEqual(['about_body'])
    expect(siteWideFieldsFor('about', 'lito')).toHaveLength(7)
    expect(siteWideFieldsFor('pricing', 'beauty')).toEqual([])
    expect(siteWideFieldsFor('contact_cards', 'fashion').map((f) => f.path[0])).toEqual(Array(4).fill('footer_contact'))
  })
})
