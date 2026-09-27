import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { careersService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { CareersPageView } from './CareersPageView'

export default function CareersPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const filter = { search: queryState.search, status: queryState.filters.status ?? '', department: '', page: queryState.page, limit: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    const patch: Record<string, string | undefined> = {}
    if (f.search !== undefined) patch.search = f.search || undefined
    if (f.status !== undefined) patch.status = f.status || undefined
    if (Object.keys(patch).length > 0) queryState.setFilters(patch)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data, isLoading } = useQuery({
    queryKey: ['careers', activeSite?.id, filter],
    queryFn: () =>
      careersService.getList({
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
  // no onError handler existed on either mutation — a failed delete/bulk
  // delete previously gave zero feedback in the CMS.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => careersService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['careers', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete career listing', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => careersService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['careers', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete career listings', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((j) => j.id) ?? []) : [])
    },
    [data],
  )

  return (
    <CareersPageView
      jobs={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onNew={() => navigate('/careers/new')}
      onEdit={(id) => navigate(`/careers/${id}/edit`)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
    />
  )
}
