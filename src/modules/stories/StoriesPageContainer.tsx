import { useNavigate } from 'react-router-dom'
import { StoriesPageView } from './StoriesPageView'
import { useStories } from './hooks/useStories'

// Bulk-delete (`bulkDeleteMutation`) already existed fully wired in
// useStories() but was never surfaced in the UI — the old raw <table> had a
// decorative, non-functional "select all"/per-row checkbox column with no
// onChange handlers at all. EnterpriseDataTable's `rowSelection`+
// `bulkActions` (skin="cms") makes that real. `selectedIds`/`handleSelect`/
// `handleSelectAll`/`sortKey`/`sortOrder`/`handleSort` from useStories() stay
// unused here — EnterpriseDataTable owns row-selection state internally
// (bulkActions.onClick receives the selected ids directly) and the original
// view never exposed sortable column headers either.
export default function StoriesPageContainer() {
  const navigate = useNavigate()
  const {
    stories, meta, isLoading,
    queryState,
    deleteMutation, bulkDeleteMutation,
  } = useStories()

  return (
    <StoriesPageView
      stories={stories}
      isLoading={isLoading}
      search={queryState.search}
      onSearchChange={queryState.setSearch}
      total={meta?.total ?? 0}
      limit={queryState.limit}
      offset={queryState.offset}
      onPageChange={(offset) => queryState.setPage(Math.floor(offset / queryState.limit) + 1)}
      onEdit={(id) => navigate(`/stories/${id}/edit`)}
      onOpenEditor={(id) => navigate(`/stories/${id}/edit`)}
      onDelete={(id) => deleteMutation.mutate(id)}
      onBulkDelete={(ids) => bulkDeleteMutation.mutate(ids)}
      statusCounts={undefined}
    />
  )
}
