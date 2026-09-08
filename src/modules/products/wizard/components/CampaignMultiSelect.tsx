/**
 * CampaignMultiSelect — link/unlink this item into Campaigns, from the
 * item's own edit form (the mirror image of CampaignItemsPanel, which links
 * from the campaign's side). Direct sibling of CollectionMultiSelect.tsx —
 * same structure, same reverse-link pattern, adapted for campaigns:
 *   - campaignsService.searchByName/getForItem instead of collectionsService's
 *     (backend: GET /campaigns/search, a bespoke route — campaigns_items.
 *     routes.ts — since the generic content-module factory backing
 *     campaigns' base CRUD has no search/reverse-lookup capability).
 *   - campaign_translations flattens onto `.title`, not `.name` (see
 *     Campaign.title in content.types.ts).
 *
 * 2026-09-08 (user request: "when i add or edit products any section for
 * add to campaign like this section but for list campaign"). Deliberately
 * scoped to `item_type: 'product'` only, same reasoning as
 * CollectionMultiSelect: Products and Services share the `products` table
 * (product_type 'service'), so item_type='product' covers both; Portfolio
 * is not wired in (different table, campaign_items has no consumer for it).
 *
 * Each add/remove is its own immediate API call (POST/DELETE
 * /campaigns/:id/items), same as CampaignItemsPanel — campaign membership
 * isn't part of this item's own save/autosave payload.
 */
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { MultiSelect } from '@litostudio/ui-cms'
import { campaignsService } from '@/services/content.service'

interface Props {
  /** null before the item has been saved once — panel renders disabled. */
  itemId: string | null
  siteId: string | null
}

export function CampaignMultiSelect({ itemId, siteId }: Readonly<Props>) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [pending, setPending] = useState(false)

  const currentQuery = useQuery({
    queryKey: ['campaign-multiselect-current', itemId],
    queryFn: () => campaignsService.getForItem(siteId!, itemId!, 'product'),
    enabled: !!itemId && !!siteId,
  })

  const searchQuery = useQuery({
    queryKey: ['campaign-multiselect-search', siteId, search],
    queryFn: () => campaignsService.searchByName(siteId!, search),
    enabled: !!siteId && !!itemId,
  })

  if (!itemId) {
    return (
      <p className="font-body text-xs text-[var(--text-muted)]">Save this item first to link it into campaigns.</p>
    )
  }

  const current = currentQuery.data?.data ?? []
  const currentIds = new Set(current.map((c) => c.id))
  const byId = new Map(current.map((c) => [c.id, c]))

  // GET /campaigns/search flattens the matching translation via
  // applyLocale() before this reaches the CMS (campaigns.items.routes.ts's
  // GET /search handler), so `.title` is real here — no need to reach into
  // a `.translations` array.
  const options = (searchQuery.data?.data ?? [])
    .filter((c) => !currentIds.has(c.id))
    .map((c) => ({ value: c.id, label: c.title ?? c.slug }))

  async function handleChange(nextIds: string[]) {
    setPending(true)
    try {
      const added = nextIds.filter((cid) => !currentIds.has(cid))
      const removed = [...currentIds].filter((cid) => !nextIds.includes(cid))
      await Promise.all([
        ...added.map((cid) => campaignsService.addItem(cid, { item_id: itemId!, item_type: 'product' })),
        ...removed.map((cid) => {
          const row = byId.get(cid)
          return row ? campaignsService.removeItem(cid, row.matched_item_id) : Promise.resolve()
        }),
      ])
      await queryClient.invalidateQueries({ queryKey: ['campaign-multiselect-current', itemId] })
    } finally {
      setPending(false)
    }
  }

  return (
    <MultiSelect
      value={[...currentIds]}
      onChange={handleChange}
      onSearchChange={setSearch}
      options={[
        ...current.map((c) => ({ value: c.id, label: c.title ?? c.slug })),
        ...options,
      ]}
      loading={currentQuery.isLoading || searchQuery.isFetching || pending}
      disabled={pending}
      placeholder="Search campaigns…"
    />
  )
}
