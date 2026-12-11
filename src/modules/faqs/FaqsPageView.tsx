import { HelpCircle, Trash2, Plus, PenLine, Search, X, Star } from 'lucide-react'
import { Button, StatusBadge, Badge, SearchInput, DataTable, Select, Switch, type DataTableColumn as Column } from '@litostudio/ui-cms'
import { formatRelative } from '@/lib/utils'
import type { Faq, FaqCategory } from '@/types/content.types'
import { CsvImportButton } from '@/modules/csv/CsvImportButton'

// NOTE: the backend relation is `faq_translations` (see content.types.ts —
// this used to read the nonexistent `.translations`, which always resolved
// to undefined, so every row in this table silently rendered "—").
function getFaqQuestion(faq: Faq): string {
  return faq.faq_translations?.[0]?.question ?? '—'
}

function getFaqAnswer(faq: Faq): string | undefined {
  return faq.faq_translations?.[0]?.answer
}

interface Filter {
  search: string
  status: string
  category_id: string
  page: number
  limit: number
}

interface Props {
  faqs: Faq[]
  categories: FaqCategory[]
  meta?: { total: number; page: number; limit: number }
  isLoading: boolean
  filter: Filter
  setFilter: (f: Partial<Filter>) => void
  selectedIds: string[]
  onSelect: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
  onNew: () => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onBulkDelete: (ids: string[]) => void
  /** 2026-09-09 (user-requested): enable/disable a FAQ directly from the list
   *  — controls whether it's live in any `site_faq`/`faq` section (both only
   *  ever pull status='active' rows from the public FAQs endpoint). */
  onToggleStatus: (id: string, checked: boolean) => void
}

export function FaqsPageView({
  faqs, categories, meta, isLoading, filter, setFilter,
  selectedIds, onSelect, onSelectAll,
  onNew, onEdit, onDelete, onBulkDelete, onToggleStatus,
}: Props) {
  const columns: Column<Faq>[] = [
    {
      key: 'question',
      header: 'Question',
      sortable: true,
      render: (faq) => (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded bg-[var(--lito-cream-alt)] flex items-center justify-center flex-shrink-0">
            <HelpCircle className="w-4 h-4 text-[var(--text-muted)]" aria-hidden />
          </div>
          <div>
            <p className="font-body text-sm font-medium text-[var(--text-muted)] truncate max-w-[300px]">
              {getFaqQuestion(faq)}
            </p>
            {getFaqAnswer(faq) && (
              <p className="font-body text-xs text-[var(--text-muted)] truncate max-w-[300px]">
                {getFaqAnswer(faq)}
              </p>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      width: '140px',
      render: (faq) => (
        faq.faq_categories
          ? <Badge variant="default">{faq.faq_categories.name}</Badge>
          : <span className="font-body text-xs text-[var(--text-faint)]">—</span>
      ),
    },
    {
      key: 'featured',
      header: '',
      width: '36px',
      render: (faq) => (
        faq.is_featured
          ? <Star className="w-4 h-4 text-[var(--s-warning,#d4a017)] fill-current" aria-label="Featured" />
          : null
      ),
    },
    {
      key: 'sort_order',
      header: 'Order',
      width: '80px',
      render: (faq) => (
        <span className="font-body text-xs text-[var(--text-muted)]">{faq.sort_order}</span>
      ),
    },
    {
      key: 'status',
      header: 'Show on site',
      width: '150px',
      render: (faq) => (
        <div className="flex items-center gap-2">
          <Switch
            checked={faq.status === 'active'}
            onChange={(checked) => onToggleStatus(faq.id, checked)}
            aria-describedby={`faq-status-${faq.id}`}
          />
          {faq.status !== 'active' && faq.status !== 'inactive' && (
            <span id={`faq-status-${faq.id}`}>
              <StatusBadge skin="cms" status={faq.status} />
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'updated_at',
      header: 'Updated',
      sortable: true,
      width: '120px',
      render: (faq) => (
        <span className="font-body text-xs text-[var(--text-muted)]">
          {formatRelative(faq.updated_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '80px',
      render: (faq) => (
        <div className="flex items-center justify-end gap-1">
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onEdit(faq.id)} aria-label="Edit">
            <PenLine className="w-3.5 h-3.5" />
          </Button>
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onDelete(faq.id)} aria-label="Delete">
            <Trash2 className="w-3.5 h-3.5 text-[var(--s-danger)]" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">FAQs</h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
            {meta ? `${meta.total} FAQ${meta.total !== 1 ? 's' : ''}` : 'Manage frequently asked questions'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CsvImportButton module="faqs" label="FAQs" />
          <Button skin="cms" leftIcon={<Plus className="w-4 h-4" />} onClick={onNew}>
            New FAQ
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <SearchInput
          skin="cms"
          icon={<Search className="w-3.5 h-3.5" />}
          clearIcon={<X className="w-3.5 h-3.5" />}
          value={filter.search}
          onChange={(search) => setFilter({ search, page: 1 })}
          placeholder="Search FAQs…"
          className="w-64"
        />
        <Select
          className="w-40"
          value={filter.status}
          onChange={(v) => setFilter({ status: v, page: 1 })}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'active', label: 'Published' },
            { value: 'draft', label: 'Draft' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
        <Select
          className="w-44"
          value={filter.category_id}
          onChange={(v) => setFilter({ category_id: v, page: 1 })}
          options={[
            { value: '', label: 'All categories' },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
      </div>

      <div className="cms-card overflow-hidden">
        <DataTable
          data={faqs}
          columns={columns}
          keyField="id"
          loading={isLoading}
          selectedIds={selectedIds}
          onSelect={onSelect}
          onSelectAll={onSelectAll}
          emptyTitle="No FAQs yet"
          emptyDescription="Add frequently asked questions to help your visitors"
          emptyIcon={<HelpCircle />}
          bulkActions={[
            {
              key: 'delete',
              label: 'Delete',
              icon: <Trash2 className="w-3.5 h-3.5" />,
              variant: 'danger',
              onClick: onBulkDelete,
            },
          ]}
        />
      </div>
    </div>
  )
}
