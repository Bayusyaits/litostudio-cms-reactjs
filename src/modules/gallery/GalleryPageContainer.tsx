import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { galleryService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { GalleryPageView } from './GalleryPageView'

export default function GalleryPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()
  const queryState = useListQueryState({ defaultLimit: 24 })
  const filter = { search: queryState.search, page: queryState.page, limit: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    if (f.search !== undefined) queryState.setSearch(f.search)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data, isLoading } = useQuery({
    queryKey: ['gallery', activeSite?.id, filter],
    queryFn: () => galleryService.getList({ site_id: activeSite!.id, ...filter }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // no onError handler existed on either mutation.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => galleryService.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['gallery', activeSite?.id] }); setSelectedIds([]) },
    onError: (err) => {
      toast.show({ message: 'Could not delete gallery item', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => galleryService.bulkDelete({ ids }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['gallery', activeSite?.id] }); setSelectedIds([]) },
    onError: (err) => {
      toast.show({ message: 'Could not delete gallery items', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => checked ? [...prev, id] : prev.filter((x) => x !== id))
  }, [])

  return (
    <GalleryPageView
      items={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
      onNew={() => navigate('/gallery/new')}
      onEdit={(id) => navigate(`/gallery/${id}/edit`)}
    />
  )
}
