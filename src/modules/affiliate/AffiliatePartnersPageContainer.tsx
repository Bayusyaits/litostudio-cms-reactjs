// modules/affiliate/AffiliatePartnersPageContainer.tsx
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { affiliateService, type CreatePartnerPayload } from '@/services/affiliate.service'
import { useOrgStore, useListQueryState } from '@litostudio/ui-cms'
import { AffiliatePartnersPageView } from './AffiliatePartnersPageView'

export default function AffiliatePartnersPageContainer() {
  const { org } = useOrgStore()
  const qc = useQueryClient()

  const queryState = useListQueryState({ defaultLimit: 20 })
  const filter = { search: queryState.search, page: queryState.page, per_page: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    if (f.search !== undefined) queryState.setSearch(f.search)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }

  const [createError, setCreateError] = useState<string | null>(null)

  const { data, isLoading, error } = useQuery({
    queryKey: ['affiliate-partners', org?.id, filter],
    queryFn: () =>
      affiliateService.listPartners({
        search: filter.search || undefined,
        page: filter.page,
        per_page: filter.per_page,
      }),
    enabled: !!org,
    staleTime: 30_000,
  })

  const createMutation = useMutation({
    mutationFn: (payload: CreatePartnerPayload) => affiliateService.createPartner(payload),
    onSuccess: () => {
      setCreateError(null)
      void qc.invalidateQueries({ queryKey: ['affiliate-partners'] })
    },
    onError: (err: Error) => setCreateError(err.message),
  })

  return (
    <AffiliatePartnersPageView
      partners={data?.data ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      error={error instanceof Error ? error.message : null}
      filter={filter}
      setFilter={setFilter}
      onCreatePartner={(payload) => createMutation.mutate(payload)}
      isCreating={createMutation.isPending}
      createError={createError}
      clearCreateError={() => setCreateError(null)}
    />
  )
}
