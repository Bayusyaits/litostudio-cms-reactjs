import { useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ordersService } from '@/services/content.service'
import { useWebsiteStore, useToast, getErrorMessage, useListQueryState } from '@litostudio/ui-cms'
import { OrdersPageView } from './OrdersPageView'
import type { OrderStatus } from '@/types/commerce.types'

export default function OrdersPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/status/page state (query-state/URL-state audit,
  // 2026-09-09) — was a local useState({ search, status, page, limit })
  // with zero URL sync; see packages/ui-cms/src/hooks/useListQueryState.ts.
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const status = (queryState.filters.status ?? '') as OrderStatus | ''

  const { data, isLoading } = useQuery({
    queryKey: ['orders', activeSite?.id, queryState.search, status, queryState.page, queryState.limit],
    queryFn: () =>
      ordersService.getList({
        site_id: activeSite!.id,
        search:  queryState.search || undefined,
        status:  status || undefined,
        page:    queryState.page,
        limit:   queryState.limit,
      }),
    enabled: !!activeSite,
    staleTime: 60 * 1000,
  })

  // Bug hunt fix (2026-07-16): this mutation had no onError at all. The
  // status <select> in OrdersPageView is controlled directly off the
  // `orders` list-query data (no local pending state), so on failure it
  // silently reverts to the pre-change value with zero feedback — the user
  // has no way to tell a permission error / invalid transition / network
  // blip from "it just didn't visually update." Surfacing the failure via
  // the shared toast system (mounted at app root, previously unused by any
  // module) and re-invalidating so the select is guaranteed to reflect the
  // server's real, authoritative status either way.
  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      ordersService.updateStatus(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not update order status', description: getErrorMessage(err), variant: 'error' })
      qc.invalidateQueries({ queryKey: ['orders', activeSite?.id] })
    },
  })

  const handleStatusChange = useCallback(
    (id: string, status: OrderStatus) => updateStatusMutation.mutate({ id, status }),
    [updateStatusMutation],
  )

  const filter = { search: queryState.search, status, page: queryState.page, limit: queryState.limit }
  const setFilter = useCallback((patch: Partial<typeof filter>) => {
    let changedFilter = false
    if (patch.search !== undefined) { queryState.setSearch(patch.search); changedFilter = true }
    if (patch.status !== undefined) { queryState.setFilter('status', patch.status || undefined); changedFilter = true }
    if (!changedFilter && patch.page !== undefined) queryState.setPage(patch.page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryState])

  return (
    <OrdersPageView
      orders={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      onStatusChange={handleStatusChange}
    />
  )
}
