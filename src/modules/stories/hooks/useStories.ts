import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { storiesService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import type { ContentStatus } from '@litostudio/ui-cms'

// Fixed server-sort — there's no sort-column UI on StoriesPageView (never
// was, even before the EnterpriseDataTable migration), so this doesn't need
// to be mutable state. Kept as a named constant rather than inlined into the
// query below purely for readability.
const SORT_KEY = 'updated_at'
const SORT_ORDER = 'desc'

export function useStories() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  // URL-synced search/status/page state (query-state/URL-state audit,
  // 2026-09-09) — was a local useState({ search, status, page, limit })
  // with zero URL sync. `status` has no UI control wired to it anywhere
  // (StoriesPageView filters by its own local `activeTab` client-side
  // instead — see that file), so it stays declared here for shape parity
  // but is never actually set; kept as a filterKey for forward-compat.
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const status = (queryState.filters.status ?? '') as ContentStatus | ''

  const { data, isLoading } = useQuery({
    queryKey: ['stories', activeSite?.id, queryState.search, status, queryState.page, queryState.limit],
    queryFn: () =>
      storiesService.getList({
        site_id: activeSite!.id,
        search: queryState.search || undefined,
        status: status || undefined,
        page: queryState.page,
        limit: queryState.limit,
        sort: SORT_KEY,
        order: SORT_ORDER,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // neither mutation had an onError handler.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => storiesService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete story', description: getErrorMessage(err), variant: 'error' })
    },
  })

  // Backs EnterpriseDataTable's `bulkActions` "Delete" button
  // (StoriesPageView.tsx) — row-selection state itself is owned internally
  // by EnterpriseDataTable, not here.
  const bulkDeleteMutation = useMutation({
    mutationFn: (ids: string[]) => storiesService.bulkDelete({ ids }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['stories', activeSite?.id] }),
    onError: (err) => {
      toast.show({ message: 'Could not delete stories', description: getErrorMessage(err), variant: 'error' })
    },
  })

  return {
    stories: data?.data ?? [],
    meta: data?.meta,
    isLoading,
    queryState,
    deleteMutation,
    bulkDeleteMutation,
  }
}
