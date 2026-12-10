import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { pricingService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { PricingPageView } from './PricingPageView'
import { PricingFormDialog } from './PricingFormDialog'
import type { PricingPackage } from '@/types/content.types'
import type { ContentStatus } from '@litostudio/ui-cms'

export default function PricingPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/status/page state (query-state/URL-state audit,
  // 2026-09-09) — was a local useState({ search, status, page, limit }).
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const status = (queryState.filters.status ?? '') as ContentStatus | ''
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  // undefined = closed, null = adding a new one
  const [editing, setEditing] = useState<PricingPackage | null | undefined>(undefined)

  const { data, isLoading } = useQuery({
    queryKey: ['pricing', activeSite?.id, queryState.search, status, queryState.page, queryState.limit],
    queryFn: () =>
      pricingService.getList({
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
  // no onError handler existed on either mutation.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => pricingService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pricing', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete pricing package', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => pricingService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pricing', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete pricing packages', description: getErrorMessage(err), variant: 'error' })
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

  const filter = { search: queryState.search, status, page: queryState.page, limit: queryState.limit }
  const setFilter = useCallback((patch: Partial<typeof filter>) => {
    let changedFilter = false
    if (patch.search !== undefined) { queryState.setSearch(patch.search); changedFilter = true }
    if (patch.status !== undefined) { queryState.setFilter('status', patch.status || undefined); changedFilter = true }
    if (!changedFilter && patch.page !== undefined) queryState.setPage(patch.page)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryState])

  return (
    <>
    <PricingPageView
      onNew={() => setEditing(null)}
      onEdit={setEditing}
      packages={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
    />
    {editing !== undefined && activeSite && (
      <PricingFormDialog item={editing ?? undefined} siteId={activeSite.id} onClose={() => setEditing(undefined)} />
    )}
    </>
  )
}
