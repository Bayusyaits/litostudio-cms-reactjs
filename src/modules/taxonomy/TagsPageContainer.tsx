import { OwnListsNotice } from '@/components/molecules/OwnListsNotice'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useCanManage } from '@/hooks/useCanManage'
import { tagService, type TagCreateRequest } from '@/services/taxonomy.service'
import { useWebsiteStore, useListQueryState } from '@litostudio/ui-cms'
import { getErrorMessage, useToast } from '@litostudio/ui-cms'
import { TagsPageView } from './TagsPageView'

export default function TagsPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const canManage = useCanManage()
  const toast = useToast()
  // URL-synced search state (query-state/URL-state audit, 2026-09-09) — was
  // a local useState(''). Tags are fetched in full and filtered client-side
  // (no server-side search/pagination here), so only `search` needs syncing.
  const queryState = useListQueryState()
  const search = queryState.search

  const { data, isLoading } = useQuery({
    queryKey: ['tags', activeSite?.id],
    queryFn: () => tagService.getList(activeSite!.id),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // getErrorMessage was already imported here but never actually wired to
  // an onError handler — neither mutation had one.
  const createMutation = useMutation({
    mutationFn: (payload: TagCreateRequest) => tagService.create(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tags', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not create tag', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tagService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tags', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete tag', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const tags = (data?.data ?? []).filter(t =>
    search ? t.name.toLowerCase().includes(search.toLowerCase()) : true,
  )

  return (
    <>
      <OwnListsNotice />
      <TagsPageView
        canManage={canManage}
        tags={tags}
        total={data?.total ?? 0}
        isLoading={isLoading}
        search={search}
        onSearch={queryState.setSearch}
        onCreate={(name) => {
          if (!activeSite) return
          const slug = name.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-')
          createMutation.mutate({ site_id: activeSite.id, name, slug })
        }}
        creating={createMutation.isPending}
        createError={createMutation.isError ? getErrorMessage(createMutation.error) : null}
        onDelete={(id) => deleteMutation.mutate(id)}
      />
    </>
  )
}
