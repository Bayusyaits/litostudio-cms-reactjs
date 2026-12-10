import { OwnListsNotice } from '@/components/molecules/OwnListsNotice'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useCanManage } from '@/hooks/useCanManage'
import { brandsService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { BrandsPageView } from './BrandsPageView'

export default function BrandsPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const canManage = useCanManage()
  const toast = useToast()
  const queryState = useListQueryState({ defaultLimit: 20 })
  const search = queryState.search
  const setSearch = queryState.setSearch

  const { data, isLoading } = useQuery({
    queryKey: ['brands', activeSite?.id, search],
    queryFn: () => brandsService.getList({ site_id: activeSite!.id, search: search || undefined }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // no onError handler existed — a failed delete previously gave zero feedback.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => brandsService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['brands', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete brand', description: getErrorMessage(err), variant: 'error' })
    },
  })

  return (
    <>
      <OwnListsNotice />
      <BrandsPageView
        canManage={canManage}
        brands={data?.data ?? []}
        isLoading={isLoading}
        search={search}
        onSearch={setSearch}
        onNew={() => navigate('/brands/new')}
        onEdit={(id) => navigate(`/brands/${id}/edit`)}
        onDelete={(id) => deleteMutation.mutate(id)}
        onOpenEditor={(id) => navigate(`/brands/${id}/edit`)}
      />
    </>
  )
}
