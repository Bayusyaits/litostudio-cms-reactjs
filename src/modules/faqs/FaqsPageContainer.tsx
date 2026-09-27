import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { faqsService, faqCategoriesService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { FaqsPageView } from './FaqsPageView'

export default function FaqsPageContainer() {
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status', 'category_id'] })
  const filter = {
    search: queryState.search,
    status: queryState.filters.status ?? '',
    category_id: queryState.filters.category_id ?? '',
    page: queryState.page,
    limit: queryState.limit,
  }
  const setFilter = (f: Partial<typeof filter>) => {
    const patch: Record<string, string | undefined> = {}
    if (f.search !== undefined) patch.search = f.search || undefined
    if (f.status !== undefined) patch.status = f.status || undefined
    if (f.category_id !== undefined) patch.category_id = f.category_id || undefined
    if (Object.keys(patch).length > 0) queryState.setFilters(patch)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const { data, isLoading } = useQuery({
    queryKey: ['faqs', activeSite?.id, filter],
    queryFn: () =>
      faqsService.getList({
        site_id: activeSite!.id,
        search: filter.search || undefined,
        status: filter.status || undefined,
        category_id: filter.category_id || undefined,
        page: filter.page,
        limit: filter.limit,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  const { data: categories } = useQuery({
    queryKey: ['faq-categories', activeSite?.id],
    queryFn: () => faqCategoriesService.getList(activeSite!.id),
    enabled: !!activeSite,
    staleTime: 5 * 60 * 1000,
  })

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // none of these 3 mutations had an onError handler.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => faqsService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faqs', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete FAQ', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => faqsService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faqs', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete FAQs', description: getErrorMessage(err), variant: 'error' })
    },
  })

  // 2026-09-09 (user-requested): quick enable/disable switch in the list —
  // toggles a FAQ between 'active' (shown live in any `site_faq`/`faq`
  // section, which only ever pull status='active' rows) and 'inactive'
  // (hidden from the site, kept in the module for later) without needing to
  // open the full editor. Any row already in 'draft'/'archived' also flips
  // straight to 'active'/'inactive' on toggle -- this switch is specifically
  // about live-or-not, not the full status lifecycle.
  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'inactive' }) =>
      faqsService.update(id, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['faqs', activeSite?.id] })
    },
    onError: (err) => {
      toast.show({ message: 'Could not update FAQ status', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((f) => f.id) ?? []) : [])
    },
    [data],
  )

  return (
    <FaqsPageView
      faqs={data?.data ?? []}
      categories={categories ?? []}
      meta={data?.meta}
      isLoading={isLoading}
      filter={filter}
      setFilter={setFilter}
      selectedIds={selectedIds}
      onSelect={handleSelect}
      onSelectAll={handleSelectAll}
      onNew={() => navigate('/faqs/new')}
      onEdit={(id) => navigate(`/faqs/${id}/edit`)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
      onToggleStatus={(id, checked) => toggleStatusMutation.mutate({ id, status: checked ? 'active' : 'inactive' })}
    />
  )
}
