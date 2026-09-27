// modules/loyalty/LoyaltyAccountsPageContainer.tsx
import { useQuery } from '@tanstack/react-query'
import { loyaltyService } from '@/services/loyalty.service'
import { useOrgStore, useListQueryState } from '@litostudio/ui-cms'
import { LoyaltyAccountsPageView } from './LoyaltyAccountsPageView'

export default function LoyaltyAccountsPageContainer() {
  const { org } = useOrgStore()

  const queryState = useListQueryState({ defaultLimit: 20 })
  const filter = { search: queryState.search, page: queryState.page, per_page: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    if (f.search !== undefined) queryState.setSearch(f.search)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ['loyalty-accounts', org?.id, filter],
    queryFn: () =>
      loyaltyService.listAccounts({
        search: filter.search || undefined,
        page: filter.page,
        per_page: filter.per_page,
      }),
    enabled: !!org,
    staleTime: 30_000,
  })

  return (
    <LoyaltyAccountsPageView
      accounts={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      error={error instanceof Error ? error.message : null}
      filter={filter}
      setFilter={setFilter}
    />
  )
}
