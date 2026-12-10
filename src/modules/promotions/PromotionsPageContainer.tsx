import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { promotionsService } from '@/services/content.service'
import { useEngagement } from '@/lib/useEngagement'
import { useWebsiteStore, useToast, getErrorMessage, useBarcodeScanner, ScanButton, useListQueryState } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import { StepUpConfirmDialog } from '@/components/StepUpConfirmDialog'
import { PromotionsPageView } from './PromotionsPageView'
import type { PromotionStatus, PromotionType } from '@/types/content.types'

export default function PromotionsPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/type/status/page state (query-state/URL-state audit,
  // 2026-09-09) — was a local useState({ search, type, status, page, limit }).
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['type', 'status'] })
  const type = (queryState.filters.type ?? '') as PromotionType | ''
  const status = (queryState.filters.status ?? '') as PromotionStatus | ''

  // 2026-09-09 (barcode/QR scanner feature): "coupon" is a promotions row
  // with type='coupon' -- same table, same code/qr_value/barcode_value
  // columns -- so entityTypes: ['promotion'] here covers coupons too, no
  // separate wiring needed. Same auto-select-on-one-result / populate-
  // search-on-multiple-or-none pattern as ProductsPageContainer.
  const { openCameraScanner, searching } = useBarcodeScanner({
    entityTypes: ['promotion'],
    siteId: activeSite?.id,
    getToken: () => useAuthStore.getState().token,
    baseUrl: import.meta.env.VITE_API_URL ?? '',
    enabled: !!activeSite,
    onOneResult: (response) => {
      const item = response.results[0]
      if (item) navigate(`/promotions/${item.id}/edit`)
    },
    onMultipleResults: (response) => queryState.setSearch(response.query),
    onNoResults: (response) => queryState.setSearch(response.query),
  })

  const { data, isLoading } = useQuery({
    queryKey: ['promotions', activeSite?.id, queryState.search, type, status, queryState.page, queryState.limit],
    queryFn: () =>
      promotionsService.getList({
        site_id: activeSite!.id,
        search: queryState.search || undefined,
        type: type || undefined,
        status: status || undefined,
        page: queryState.page,
        per_page: queryState.limit,
      }),
    enabled: !!activeSite,
    staleTime: 60 * 1000,
  })

  // Bug hunt fix (2026-07-16): no onError at all, and PromotionsPageView
  // renders no delete-error state whatsoever — a failed delete (permission
  // error, network blip, or a backend rule rejecting it) previously gave
  // the user zero feedback. This is worse than the orders silent-failure
  // case: the user goes through the full step-up TOTP confirmation
  // ceremony, watches the dialog close as if it succeeded, and has no way
  // to know the promotion is still live. Same toast + re-invalidate fix as
  // orders' updateStatusMutation.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => promotionsService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['promotions', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete promotion', description: getErrorMessage(err), variant: 'error' })
      qc.invalidateQueries({ queryKey: ['promotions', activeSite?.id] })
    },
  })

  // Deleting a promotion is one of the three step-up-gated actions
  // (dev-spec-promo-tier1-display-multisite-mfa-2026-07-15.md, Workstream H,
  // Requirement #11) — a live TOTP confirmation replaces the plain
  // window.confirm() this used to use, same reasoning as activate/org-wide
  // in PromotionFormPage.tsx: an accidental click here is a real pricing/
  // availability mistake, not just an annoyance.
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)

  function handleDelete(id: string) {
    setPendingDeleteId(id)
  }

  const filter = { search: queryState.search, type, status, page: queryState.page, limit: queryState.limit }
  const setFilter = (patch: Partial<typeof filter>) => {
    let changedFilter = false
    if (patch.search !== undefined) { queryState.setSearch(patch.search); changedFilter = true }
    if (patch.type !== undefined) { queryState.setFilter('type', patch.type || undefined); changedFilter = true }
    if (patch.status !== undefined) { queryState.setFilter('status', patch.status || undefined); changedFilter = true }
    if (!changedFilter && patch.page !== undefined) queryState.setPage(patch.page)
  }

  const engagement = useEngagement('promotions', data?.data.map((row) => row.id) ?? [])

  return (
    <>
      <PromotionsPageView
        promotions={data?.data ?? []}
        engagement={engagement}
        meta={data?.meta}
        isLoading={isLoading}
        filter={filter}
        setFilter={setFilter}
        onNew={() => navigate('/promotions/new')}
        onEdit={(id) => navigate(`/promotions/${id}/edit`)}
        onDelete={handleDelete}
        scanButton={<ScanButton skin="cms" onClick={openCameraScanner} loading={searching} />}
      />
      <StepUpConfirmDialog
        open={pendingDeleteId !== null}
        onClose={() => setPendingDeleteId(null)}
        title="Delete this promotion?"
        description="This cannot be undone. Confirm with your authenticator app to permanently delete this promotion."
        onConfirmed={() => {
          if (pendingDeleteId) deleteMutation.mutate(pendingDeleteId)
        }}
      />
    </>
  )
}
