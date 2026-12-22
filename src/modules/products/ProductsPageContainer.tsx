import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { productsService } from '@/services/content.service'
import { http, useWebsiteStore, useBarcodeScanner, ScanButton, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import { ProductsPageView } from './ProductsPageView'
import { useEngagement } from '@/lib/useEngagement'
import { useInlineRowSave } from '@/hooks/useInlineRowSave'
import type { Product, ProductType } from '@/types/content.types'

export default function ProductsPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/status/product_type/page state (query-state/URL-state
  // audit, 2026-09-09) — was a local useState({ search, status,
  // product_type, page, limit }).
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status', 'product_type'] })
  const status = queryState.filters.status ?? ''
  const productType = (queryState.filters.product_type ?? '') as ProductType | ''
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  // 2026-09-09 (barcode/QR scanner feature): search Products by SKU,
  // barcode, or QR value via camera scan or an external HID-keyboard
  // scanner. A single exact match auto-selects -- opening the edit page is
  // what "select a result" means in a CMS list -- while multiple or zero
  // matches just populate the existing text search box (queryState.search,
  // already sent to the backend, which now also matches sku/barcode
  // ilike) so the normal list/empty-state UI takes over. No separate
  // results UI needed.
  const { openCameraScanner, searching } = useBarcodeScanner({
    entityTypes: ['product'],
    siteId: activeSite?.id,
    getToken: () => useAuthStore.getState().token,
    baseUrl: import.meta.env.VITE_API_URL ?? '',
    enabled: !!activeSite,
    onOneResult: (response) => {
      const item = response.results[0]
      if (item) navigate(`/products/${item.id}/edit`)
    },
    onMultipleResults: (response) => queryState.setSearch(response.query),
    onNoResults: (response) => queryState.setSearch(response.query),
  })

  const { data, isLoading } = useQuery({
    queryKey: ['products', activeSite?.id, queryState.search, status, productType, queryState.page, queryState.limit],
    queryFn: () =>
      productsService.getList({
        site_id: activeSite!.id,
        search: queryState.search || undefined,
        status: status || undefined,
        // 2026-07-25 bug fix (QA audit, High #6): this was never sent, so
        // the Type filter only ever narrowed the current fetched page
        // client-side in ProductsPageView, silently losing rows outside it
        // while the total count kept reporting the unfiltered total.
        type: productType || undefined,
        page: queryState.page,
        limit: queryState.limit,
      }),
    enabled: !!activeSite,
    // BUG FIX (2026-08-24, dead-product-link audit): 2min staleTime let this
    // list keep showing rows for products already deleted elsewhere (another
    // tab, another admin, a script) — clicking one navigated to a real-looking
    // /products/:id/edit URL that 404'd ("Product with id '...' not found").
    // Always refetch on mount/focus so the list a merchant clicks from is
    // never more than a moment stale.
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // neither mutation below had an onError handler — a failed delete/bulk
  // delete (permission error, FK constraint, network blip) previously gave
  // the merchant zero feedback: the row(s) just silently stayed in the
  // list. Same toast + getErrorMessage pattern already used by
  // PagesPageContainer.tsx and the other reference files in this sweep.
  const engagement = useEngagement('products', data?.data.map((p) => p.id) ?? [])

  const saveRow = useInlineRowSave<Product>(['products', activeSite?.id], 'product')

  const saveInline = useCallback(
    (id: string, payload: Record<string, unknown>, patchRow: (row: Product) => Product) => saveRow(() => productsService.update(id, payload as never), patchRow, id),
    [saveRow],
  )
  // A variant is edited through its own endpoint; its row is patched inside the product it belongs to.
  const saveVariant = useCallback(
    (productId: string, variantId: string, payload: Record<string, unknown>, patch: (v: NonNullable<Product['variants']>[number]) => NonNullable<Product['variants']>[number]) =>
      saveRow(
        () => http.patch(`/api/v1/cms/content/products/${productId}/variants/${variantId}`, payload),
        (r) => ({ ...r, variants: r.variants?.map((v) => (v.id === variantId ? patch(v) : v)) }),
        productId,
      ),
    [saveRow],
  )

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productsService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete product', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => productsService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['products', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete products', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((p) => p.id) ?? []) : [])
    },
    [data],
  )

  const filter = {
    search: queryState.search,
    status,
    product_type: productType,
    page: queryState.page,
    limit: queryState.limit,
  }
  const setFilter = useCallback((patch: Partial<typeof filter>) => {
    let changedFilter = false
    if (patch.search !== undefined) { queryState.setSearch(patch.search); changedFilter = true }
    if (patch.status !== undefined) { queryState.setFilter('status', patch.status || undefined); changedFilter = true }
    if (patch.product_type !== undefined) { queryState.setFilter('product_type', patch.product_type || undefined); changedFilter = true }
    if (!changedFilter && patch.page !== undefined) queryState.setPage(patch.page)
     
  }, [queryState])

  return (
    <ProductsPageView
      products={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      engagement={engagement}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onNew={() => navigate('/products/new')}
      onImport={() => navigate('/products/mass-upload')}
      onEdit={(id) => navigate(`/products/${id}/edit`)}
      onOpenEditor={(id) => navigate(`/products/${id}/edit`)}
      onInlineSave={saveInline}
      onVariantSave={saveVariant}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
      scanButton={<ScanButton skin="cms" onClick={openCameraScanner} loading={searching} />}
    />
  )
}
