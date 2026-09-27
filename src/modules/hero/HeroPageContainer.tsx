import { useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { heroService } from '@/services/content.service'
import { useWebsiteStore, useListQueryState, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { HeroPageView } from './HeroPageView'
import { HeroFormModal } from './HeroFormModal'
import type { HeroSlide, HeroStatus } from '@/types/content.types'

export default function HeroPageContainer() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()

  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const filter = { search: queryState.search, status: (queryState.filters.status ?? '') as HeroStatus | '', page: queryState.page, limit: queryState.limit }
  const setFilter = (f: Partial<typeof filter>) => {
    const patch: Record<string, string | undefined> = {}
    if (f.search !== undefined) patch.search = f.search || undefined
    if (f.status !== undefined) patch.status = f.status || undefined
    if (Object.keys(patch).length > 0) queryState.setFilters(patch)
    else if (f.page !== undefined) queryState.setPage(f.page)
  }
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  // null = closed | undefined = create mode | HeroSlide = edit mode
  const [modalSlide, setModalSlide] = useState<HeroSlide | undefined | null>(null)
  const isModalOpen = modalSlide !== null

  // ── Queries ───────────────────────────────────────────────────────────────

  const { data, isLoading } = useQuery({
    queryKey: ['hero', activeSite?.id, filter],
    queryFn: () =>
      heroService.getList({
        site_id: activeSite!.id,
        search:  filter.search || undefined,
        status:  filter.status || undefined,
        page:    filter.page,
        limit:   filter.limit,
      }),
    enabled: !!activeSite,
    staleTime: 2 * 60 * 1000,
  })

  // ── Mutations ─────────────────────────────────────────────────────────────

  // 2026-09-11 (senior-qa audit fix — punch list #22, 29-file onError sweep):
  // no onError handler existed on either mutation.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => heroService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hero', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete hero slide', description: getErrorMessage(err), variant: 'error' })
    },
  })

  const bulkDeleteMutation = useMutation({
    mutationFn: ({ ids }: { ids: string[] }) => heroService.bulkDelete({ ids }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hero', activeSite?.id] })
      setSelectedIds([])
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete hero slides', description: getErrorMessage(err), variant: 'error' })
    },
  })

  // ── Handlers ─────────────────────────────────────────────────────────────

  const handleSelect = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }, [])

  const handleSelectAll = useCallback(
    (checked: boolean) => {
      setSelectedIds(checked ? (data?.data.map((h) => h.id) ?? []) : [])
    },
    [data],
  )

  const handleSaved = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['hero', activeSite?.id] })
    setModalSlide(null)
  }, [qc, activeSite?.id])

  return (
    <>
      <HeroPageView
        slides={data?.data ?? []}
        meta={data?.meta}
        isLoading={isLoading}
        filter={filter}
        setFilter={setFilter}
        selectedIds={selectedIds}
        onSelect={handleSelect}
        onSelectAll={handleSelectAll}
        onCreate={() => setModalSlide(undefined)}
        onEdit={(slide) => setModalSlide(slide)}
        onDelete={(id) => deleteMutation.mutate(id)}
        onBulkDelete={(ids) => bulkDeleteMutation.mutate({ ids })}
      />

      {isModalOpen && activeSite && (
        <HeroFormModal
          slide={modalSlide ?? undefined}
          siteId={activeSite.id}
          onClose={() => setModalSlide(null)}
          onSaved={handleSaved}
        />
      )}
    </>
  )
}
