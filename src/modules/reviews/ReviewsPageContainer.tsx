import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { reviewsService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { ReviewsPageView } from './ReviewsPageView'
import type { ReviewStatus } from '@/types/content.types'

export default function ReviewsPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/status/page state (query-state/URL-state audit,
  // 2026-09-09) — was a local useState({ search, status, page, limit }).
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const status = (queryState.filters.status ?? '') as ReviewStatus | ''
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data, isLoading } = useQuery({
    queryKey: ['reviews', activeSite?.id, queryState.search, status, queryState.page, queryState.limit],
    queryFn: () =>
      reviewsService.getList({
        site_id: activeSite!.id,
        search: queryState.search || undefined,
        status: status || undefined,
        page: queryState.page,
        limit: queryState.limit,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // none of these 5 mutations had an onError handler — a failed
  // approve/reject/feature-toggle/delete previously gave zero feedback,
  // directly relevant to the user-reported Reviews inconsistency.
  const approveMutation = useMutation({
    mutationFn: (id: string) => reviewsService.update(id, { status: 'approved' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reviews', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not approve review', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (id: string) => reviewsService.update(id, { status: 'rejected' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reviews', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not reject review', description: getErrorMessage(err), variant: 'error' })
    },
  })

  // 2026-09-09 (user-requested Reviews section): is_featured is the "show
  // in section" flag the public Reviews block (all 3 templates) filters
  // on, capped at 6 — see SECTION_REVIEWS / useSiteReviews.ts.
  const toggleFeaturedMutation = useMutation({
    mutationFn: ({ id, featured }: { id: string; featured: boolean }) =>
      reviewsService.update(id, { is_featured: featured }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reviews', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not update review visibility', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const replyMutation = useMutation({
    mutationFn: ({ id, reply }: { id: string; reply: string }) => reviewsService.update(id, { admin_reply: reply }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reviews', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not save the reply', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => reviewsService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reviews', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete review', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => reviewsService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reviews', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete reviews', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((r) => r.id) ?? []) : [])
    },
    [data],
  )

  const filter = { search: queryState.search, status, page: queryState.page, limit: queryState.limit }
  const setFilter = useCallback((patch: Partial<typeof filter>) => {
    let changedFilter = false
    if (patch.search !== undefined) { queryState.setSearch(patch.search); changedFilter = true }
    if (patch.status !== undefined) { queryState.setFilter('status', patch.status || undefined); changedFilter = true }
    if (!changedFilter && patch.page !== undefined) queryState.setPage(patch.page)
     
  }, [queryState])

  return (
    <ReviewsPageView
      reviews={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onApprove={(id) => approveMutation.mutate(id)}
      onReject={(id) => rejectMutation.mutate(id)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
      onReply={(id, reply) => replyMutation.mutate({ id, reply })}
      onToggleFeatured={(id, featured) => toggleFeaturedMutation.mutate({ id, featured })}
    />
  )
}
