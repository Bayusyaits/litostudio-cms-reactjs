import { Briefcase, Trash2, LayoutTemplate, Pencil, Plus, Search, X } from 'lucide-react'
import { Button, SearchInput, DataTable, Select, type DataTableColumn as Column } from '@litostudio/ui-cms'
import { formatRelative } from '@/lib/utils'
import type { Service } from '@/types/content.types'
import type { ContentStatus } from '@litostudio/ui-cms'
import { InlineCell } from '@/components/molecules/InlineCell'
import { StatusSelect } from '@/components/molecules/StatusSelect'
import { CsvImportButton } from '@/modules/csv/CsvImportButton'

function getServiceTitle(s: Service): string {
  return s.translations?.[0]?.title ?? s.slug ?? '—'
}

function getServiceExcerpt(s: Service): string | undefined {
  return s.translations?.[0]?.excerpt
}

interface Filter {
  search: string
  status: ContentStatus | ''
  page: number
  limit: number
}

interface Props {
  services: Service[]
  meta?: { total: number; page: number; limit: number }
  isLoading: boolean
  filter: Filter
  setFilter: (f: Partial<Filter>) => void
  selectedIds: string[]
  onSelect: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onOpenEditor: (id: string) => void
  onBulkDelete: (ids: string[]) => void
  onNew: () => void
  /** Saves one edited cell; rejects when the save fails. */
  onInlineSave: (id: string, payload: Record<string, unknown>, patchRow: (row: Service) => Service) => Promise<void>
}

export function ServicesPageView({
  services, meta, isLoading, filter, setFilter,
  selectedIds, onSelect, onSelectAll,
  onEdit, onDelete, onOpenEditor, onBulkDelete, onNew, onInlineSave,
}: Props) {
  const columns: Column<Service>[] = [
    {
      key: 'title',
      header: 'Service',
      sortable: true,
      render: (s) => (
        <div className="flex items-center gap-3">
          {s.cover_image ? (
            <img
              src={s.cover_image}
              alt={getServiceTitle(s)}
              className="w-9 h-9 rounded-md object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded bg-[var(--lito-cream-alt)] flex items-center justify-center flex-shrink-0">
              <Briefcase className="w-4 h-4 text-[var(--text-muted)]" aria-hidden />
            </div>
          )}
          <div className="min-w-0 w-[260px]">
            <InlineCell
              label={`Name of ${getServiceTitle(s)}`} value={getServiceTitle(s)} required maxLength={200}
              onSave={(v) => onInlineSave(s.id, { translation: { locale: s.translations?.[0]?.locale ?? 'id', title: v } },
                (r) => ({ ...r, translations: r.translations.map((t, i) => (i === 0 ? { ...t, title: String(v) } : t)) }))}
            />
            {getServiceExcerpt(s) && <p className="font-body text-xs text-[var(--text-muted)] truncate pl-2">{getServiceExcerpt(s)}</p>}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      width: '140px',
      render: (s) =>
        s.category ? (
          <span className="px-[9px] py-[3px] rounded-full text-[11px] font-medium bg-[rgba(26,74,90,0.08)] text-[var(--lito-teal)] font-body">
            {s.category}
          </span>
        ) : (
          <span className="font-body text-xs text-[var(--text-muted)]">—</span>
        ),
    },
    {
      key: 'price',
      header: 'Price',
      width: '160px',
      render: (s) => (
        <InlineCell
          label={`Price of ${getServiceTitle(s)}`} type="number" min={0} align="right" value={s.price} placeholder="150000"
          currency={s.currency}
          onSave={(v) => onInlineSave(s.id, { price: v }, (r) => ({ ...r, price: v as number | null }))}
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '140px',
      render: (s) => (
        <StatusSelect
          value={s.status} label={`Status of ${getServiceTitle(s)}`} activeLabel="Published"
          onSave={(v) => onInlineSave(s.id, { status: v }, (r) => ({ ...r, status: v as Service['status'] }))}
        />
      ),
    },
    {
      key: 'updated_at',
      header: 'Updated',
      sortable: true,
      width: '120px',
      render: (s) => (
        <span className="font-body text-xs text-[var(--text-muted)]">
          {formatRelative(s.updated_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '60px',
      render: (s) => (
        <div className="flex items-center justify-end gap-1">
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onEdit(s.id)} aria-label="Edit fields" title="Edit fields">
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onOpenEditor(s.id)} aria-label="Open in editor" title="Open in editor">
            <LayoutTemplate className="w-3.5 h-3.5" />
          </Button>
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onDelete(s.id)} aria-label="Delete">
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
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">Services</h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
            {meta ? `${meta.total} service${meta.total !== 1 ? 's' : ''}` : 'Manage your service offerings'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CsvImportButton module="services" label="Services" />
          <Button skin="cms" onClick={onNew} leftIcon={<Plus className="w-4 h-4" />}>
            New Service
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
          placeholder="Search services…"
          className="w-64"
        />
        <Select
          className="w-44"
          value={filter.status}
          onChange={(v) => setFilter({ status: v as ContentStatus | '', page: 1 })}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'active', label: 'Published' },
            { value: 'draft', label: 'Draft' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
      </div>

      <div className="cms-card overflow-hidden">
        <DataTable
          data={services}
          columns={columns}
          keyField="id"
          loading={isLoading}
          selectedIds={selectedIds}
          onSelect={onSelect}
          onSelectAll={onSelectAll}
          emptyTitle="No services yet"
          emptyDescription="Add your photography services and packages"
          emptyIcon={<Briefcase />}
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
