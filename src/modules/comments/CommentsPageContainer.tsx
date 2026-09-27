import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { commentsService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { CommentsPageView } from './CommentsPageView'
import type { CommentStatus } from '@/types/content.types'

export default function CommentsPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const filter = { search: queryState.search, status: (queryState.filters.status ?? '') as CommentStatus | '', page: queryState.page, limit: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    const patch: Record<string, string | undefined> = {}
    if (f.search !== undefined) patch.search = f.search || undefined
    if (f.status !== undefined) patch.status = f.status || undefined
    if (Object.keys(patch).length > 0) queryState.setFilters(patch)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data, isLoading } = useQuery({
    queryKey: ['comments', activeSite?.id, filter],
    queryFn: () =>
      commentsService.getList({
        site_id: activeSite!.id,
        search: filter.search || undefined,
        status: filter.status || undefined,
        page: filter.page,
        limit: filter.limit,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // none of these 5 mutations had an onError handler — a failed
  // approve/reject/spam/delete/bulk-delete previously gave zero feedback,
  // leaving a moderator unsure whether their click actually did anything.
  const approveMutation = useMutation({
    mutationFn: (id: string) => commentsService.update(id, { status: 'approved' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not approve comment', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const rejectMutation = useMutation({
    mutationFn: (id: string) => commentsService.update(id, { status: 'rejected' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not reject comment', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const spamMutation = useMutation({
    mutationFn: (id: string) => commentsService.update(id, { status: 'spam' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['comments', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not mark comment as spam', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => commentsService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete comment', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => commentsService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['comments', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete comments', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((c) => c.id) ?? []) : [])
    },
    [data],
  )

  return (
    <CommentsPageView
      comments={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onApprove={(id) => approveMutation.mutate(id)}
      onReject={(id) => rejectMutation.mutate(id)}
      onSpam={(id) => spamMutation.mutate(id)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
    />
  )
}
