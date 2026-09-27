import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { newsletterService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { NewsletterPageView } from './NewsletterPageView'
import type { NewsletterStatus } from '@/types/commerce.types'

export default function NewsletterPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  const queryState = useListQueryState({ defaultLimit: 50, filterKeys: ['status'] })
  const filter = { search: queryState.search, status: (queryState.filters.status ?? '') as NewsletterStatus | '', page: queryState.page, limit: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    const patch: Record<string, string | undefined> = {}
    if (f.search !== undefined) patch.search = f.search || undefined
    if (f.status !== undefined) patch.status = f.status || undefined
    if (Object.keys(patch).length > 0) queryState.setFilters(patch)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }

  const { data, isLoading } = useQuery({
    queryKey: ['newsletter', activeSite?.id, filter],
    queryFn: () =>
      newsletterService.getList({
        site_id: activeSite!.id,
        search:  filter.search || undefined,
        status:  filter.status || undefined,
        page:    filter.page,
        limit:   filter.limit,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // neither mutation had an onError handler.
  const updateMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: NewsletterStatus }) =>
      newsletterService.update(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['newsletter', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not update subscriber status', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => newsletterService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['newsletter', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete subscriber', description: getErrorMessage(err), variant: 'error' })
    },
  })

  return (
    <NewsletterPageView
      subscribers={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      onUpdateStatus={(id, status) => updateMutation.mutate({ id, status })}
      onDelete={(id) => deleteMutation.mutate(id)}
    />
  )
}
