import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { servicesService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { ServicesPageView } from './ServicesPageView'
import { useInlineRowSave } from '@/hooks/useInlineRowSave'
import type { Service } from '@/types/content.types'
import type { ContentStatus } from '@litostudio/ui-cms'

export default function ServicesPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/status/page state (query-state/URL-state audit,
  // 2026-09-09) — was a local useState({ search, status, page, limit }).
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const status = (queryState.filters.status ?? '') as ContentStatus | ''
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data, isLoading } = useQuery({
    queryKey: ['services', activeSite?.id, queryState.search, status, queryState.page, queryState.limit],
    queryFn: () =>
      servicesService.getList({
        site_id: activeSite!.id,
        search: queryState.search || undefined,
        status: status || undefined,
        page: queryState.page,
        limit: queryState.limit,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  const saveRow = useInlineRowSave<Service>(['services', activeSite?.id], 'service')

  const saveInline = useCallback(
    (id: string, payload: Record<string, unknown>, patchRow: (row: Service) => Service) => saveRow(() => servicesService.update(id, payload as never), patchRow, id),
    [saveRow],
  )

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // no onError handler existed on either mutation.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => servicesService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['services', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete service', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => servicesService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['services', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete services', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((s) => s.id) ?? []) : [])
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
    <ServicesPageView
      onInlineSave={saveInline}
      services={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onNew={() => navigate('/services/new')}
      onEdit={(id) => navigate(`/services/${id}/edit`)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onOpenEditor={(id) => navigate(`/services/${id}/edit`)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
    />
  )
}
