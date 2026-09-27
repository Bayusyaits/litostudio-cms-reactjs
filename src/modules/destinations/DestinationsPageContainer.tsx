import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { destinationsService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { DestinationsPageView } from './DestinationsPageView'

export default function DestinationsPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()
  const queryState = useListQueryState({ defaultLimit: 20 })
  const search = queryState.search
  const setSearch = queryState.setSearch

  const { data, isLoading } = useQuery({
    queryKey: ['destinations', activeSite?.id, search],
    queryFn: () => destinationsService.getList({ site_id: activeSite!.id, search: search || undefined }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // no onError handler existed — a failed delete previously gave zero feedback.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => destinationsService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['destinations', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete destination', description: getErrorMessage(err), variant: 'error' })
    },
  })

  return (
    <DestinationsPageView
      destinations={data?.data ?? []}
      isLoading={isLoading}
      search={search}
      onSearch={setSearch}
      onNew={() => navigate('/destinations/new')}
      onEdit={(id) => navigate(`/destinations/${id}/edit`)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onOpenEditor={(id) => navigate(`/destinations/${id}/edit`)}
    />
  )
}
