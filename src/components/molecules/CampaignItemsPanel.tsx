/**
 * CampaignItemsPanel — search-and-add product/service picker for a
 * Campaign's linked items (campaign_items pivot table).
 *
 * CMS-FORM-STANDARDIZATION-2026-09-08: mirrors CollectionItemsPanel.tsx
 * (apps/cms/src/components/molecules/CollectionItemsPanel.tsx) — same
 * Combobox-based search-then-add UX, same immediate-POST-on-select
 * behavior, same removable-row list — because the user asked specifically
 * for Collections' product-search pattern to become the standard other
 * content editors (Campaigns, Promotions) are brought up to.
 *
 * Two intentional differences from CollectionItemsPanel:
 *   1. No collection_type gate — a Campaign is always linkable (there's
 *      only one "type" of campaign), so this panel never renders the
 *      "not supported for this type" branch.
 *   2. The product search additionally surfaces services for free:
 *      productsService.getList() only filters by product_type when a
 *      `type` param is passed (products.routes.ts line ~561/928), and this
 *      panel never passes one, so results already include product_type
 *      'service'/'package' rows (services/pricing packages live in the
 *      same `products` table, see content.service.ts). A campaign is
 *      real-world likely to bundle a bookable service with physical
 *      products (e.g.
 *      "Summer Portrait Session 2026"), and the backend's campaign_items
 *      route intentionally has no Type Locking Rule (see migrations/
 *      20260908040000_campaign_items.sql) — locking a campaign to one
 *      item_type the way Collections does would be a functional
 *      regression here, not a safety property worth keeping.
 *
 * Same disabled-until-saved convention as CollectionItemsPanel:
 * campaign_items.campaign_id is a hard NOT NULL FK, so there's nothing to
 * attach an item to before the first save.
 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Combobox, useToast } from '@litostudio/ui-cms'
import { campaignsService, productsService } from '@/services/content.service'
import type { Campaign } from '@/types/content.types'

interface Props {
  /** null in CREATE mode (not saved yet) — panel renders disabled. */
  campaignId: string | null
  siteId: string | null
}

function ItemRow({
  itemId, sortOrder, onRemove, removing,
}: {
  itemId: string
  sortOrder: number
  onRemove: () => void
  removing: boolean
}) {
  const { data: product } = useQuery({
    queryKey: ['campaign-item-product', itemId],
    queryFn: () => productsService.getById(itemId),
    staleTime: 5 * 60 * 1000,
  })

  return (
    <div className="flex items-center gap-3 py-2 px-1 border-b border-[var(--lito-border)] last:border-b-0">
      <div className="w-9 h-9 rounded-md bg-[var(--cms-surface-2)] overflow-hidden shrink-0">
        {product?.cover_image && (
          <img src={product.cover_image} alt="" className="w-full h-full object-cover" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-body text-xs font-medium text-[var(--text-primary)] truncate">
          {product?.name ?? (product === undefined ? 'Loading…' : `(deleted item ${itemId.slice(0, 8)})`)}
        </p>
        <p className="font-body text-[11px] text-[var(--text-faint)]">Sort order: {sortOrder}</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        disabled={removing}
        aria-label="Remove from campaign"
        className="p-1.5 rounded text-[var(--text-faint)] hover:text-[var(--s-danger)] hover:bg-[var(--cms-danger-bg)] disabled:opacity-50"
      >
        <X size={14} />
      </button>
    </div>
  )
}

export function CampaignItemsPanel({ campaignId, siteId }: Readonly<Props>) {
  const queryClient = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)

  const campaignQuery = useQuery<Campaign>({
    queryKey: ['campaign-items-panel', campaignId],
    queryFn: () => campaignsService.getById(campaignId!),
    enabled: !!campaignId,
  })

  const trimmedSearch = search.trim()
  const productsQuery = useQuery({
    queryKey: ['campaign-item-search', siteId, trimmedSearch],
    queryFn: () => productsService.getList({ site_id: siteId!, search: trimmedSearch || undefined, limit: 20 }),
    enabled: !!siteId && !!campaignId,
  })

  if (!campaignId) {
    return (
      <div className="cms-card p-4 space-y-1.5">
        <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Campaign Items</h3>
        <p className="font-body text-xs text-[var(--text-muted)]">Save the campaign first to add products or services to it.</p>
      </div>
    )
  }

  const items = campaignQuery.data?.items ?? []
  const existingItemIds = new Set(items.map((it) => it.item_id))

  const productOptions = (productsQuery.data?.data ?? [])
    .filter((p) => !existingItemIds.has(p.id))
    .map((p) => ({
      value: p.id,
      label: p.name,
      // See CollectionItemsPanel.tsx's matching comment: `avatar` renders as
      // a raw ReactNode with no sizing of its own, so a plain URL string
      // would print as text, not an image — must be an actual <img>.
      ...(p.cover_image ? { avatar: <img src={p.cover_image} alt="" className="h-6 w-6 rounded object-cover" /> } : {}),
    }))

  async function handleAdd(itemId: string) {
    if (!campaignId) return
    setAdding(true)
    try {
      await campaignsService.addItem(campaignId, { item_id: itemId, item_type: 'product', sort_order: items.length })
      setSearch('')
      await queryClient.invalidateQueries({ queryKey: ['campaign-items-panel', campaignId] })
      toast.show({ message: 'Item added to campaign', variant: 'success' })
    } catch (err) {
      toast.show({ message: err instanceof Error ? err.message : 'Failed to add item', variant: 'error' })
    } finally {
      setAdding(false)
    }
  }

  async function handleRemove(campaignItemId: string) {
    if (!campaignId) return
    setRemovingId(campaignItemId)
    try {
      await campaignsService.removeItem(campaignId, campaignItemId)
      await queryClient.invalidateQueries({ queryKey: ['campaign-items-panel', campaignId] })
    } catch (err) {
      toast.show({ message: err instanceof Error ? err.message : 'Failed to remove item', variant: 'error' })
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="cms-card p-4 space-y-3">
      <div>
        <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Campaign Items</h3>
        <p className="font-body text-[11px] text-[var(--text-muted)]">
          Products and services linked here are what this campaign promotes on the storefront.
        </p>
      </div>

      {items.length > 0 && (
        <div className="rounded-lg border border-[var(--lito-border)]">
          {items.map((it) => (
            <ItemRow
              key={it.id}
              itemId={it.item_id}
              sortOrder={it.sort_order}
              removing={removingId === it.id}
              onRemove={() => handleRemove(it.id)}
            />
          ))}
        </div>
      )}
      {items.length === 0 && !campaignQuery.isLoading && (
        <p className="font-body text-xs text-[var(--text-faint)] italic">No items linked yet.</p>
      )}

      <div className="space-y-1.5">
        <label className="cms-label">Add a product or service</label>
        <Combobox
          value={null}
          onChange={handleAdd}
          onSearchChange={setSearch}
          options={productOptions}
          loading={productsQuery.isFetching || adding}
          disabled={adding}
          placeholder="Search products or services by name…"
        />
      </div>
    </div>
  )
}
