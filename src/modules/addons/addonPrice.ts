// The price line on an add-on card. Prices are the published ones the billing page charges.
import { priceLabel, type CatalogItem } from '@litostudio/ui-cms'
import type { Addon, OrgAddon } from '@/services/addon.service'

type Catalog = { currency: 'IDR' | 'USD'; items: CatalogItem[] } | undefined

export function addonPriceText(addon: Pick<Addon, 'slug' | 'tier'>, orgAddon: Pick<OrgAddon, 'from_plan'> | null, catalog: Catalog): string | null {
  if (addon.tier !== 'marketplace') return 'Free'
  // Not loaded (or failed): say nothing, rather than claim there is no price.
  if (!catalog) return orgAddon?.from_plan ? 'Included in your plan' : null
  const item = catalog.items.find((i) => i.key === addon.slug)
  if (!item) return orgAddon?.from_plan ? 'Included in your plan' : 'Price not set yet'
  const price = [priceLabel(item, 'monthly', catalog.currency), item.billing_model === 'recurring' && item.yearly !== null ? priceLabel(item, 'yearly', catalog.currency) : null]
    .filter(Boolean).join(' or ')
  return orgAddon?.from_plan ? `${price} · already active` : price
}
