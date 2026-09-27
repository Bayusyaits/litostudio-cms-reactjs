// modules/affiliate/AffiliatePartnersPageView.tsx
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Percent, Search, X, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { SearchInput, DataTable, Button, type DataTableColumn as Column } from '@litostudio/ui-cms'
import type { AffiliatePartnerListRow, ListMeta, CreatePartnerPayload } from '@/services/affiliate.service'

interface Filter {
  search: string
  page: number
  per_page: number
}

interface Props {
  partners: AffiliatePartnerListRow[]
  meta?: ListMeta
  isLoading: boolean
  error: string | null
  filter: Filter
  setFilter: (f: Partial<Filter>) => void
  onCreatePartner: (payload: CreatePartnerPayload) => void
  isCreating: boolean
  createError: string | null
  clearCreateError: () => void
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

export function AffiliatePartnersPageView({
  partners, meta, isLoading, error, filter, setFilter,
  onCreatePartner, isCreating, createError, clearCreateError,
}: Props) {
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [rateInput, setRateInput] = useState('')

  const rate = Number(rateInput)
  const canSubmit = email.trim() !== '' && rateInput.trim() !== '' && rate >= 0 && rate <= 100 && !isCreating

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    onCreatePartner({ email: email.trim(), name: name.trim() || undefined, commission_rate: rate })
    setEmail('')
    setName('')
    setRateInput('')
    setShowCreateForm(false)
  }

  const columns: Column<AffiliatePartnerListRow>[] = [
    {
      key: 'email',
      header: 'Partner',
      render: (p) => (
        <Link
          to={`/affiliate/partners/${p.id}`}
          className="font-body text-sm font-medium text-[var(--text-primary)] underline decoration-transparent hover:decoration-current"
        >
          {p.name ? `${p.name} (${p.email})` : p.email}
        </Link>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      width: '110px',
      render: (p) => <span className="font-body text-xs text-[var(--text-muted)]">?aff={p.code}</span>,
    },
    {
      key: 'commission_rate',
      header: 'Rate',
      width: '90px',
      render: (p) => <span className="font-body text-sm font-semibold text-[var(--text-primary)]">{p.commission_rate}%</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      render: (p) => (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
            p.status === 'active' ? 'bg-[var(--s-success-soft,#e6f4ea)] text-[var(--s-success,#1a7f37)]' : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
          }`}
        >
          {p.status}
        </span>
      ),
    },
    {
      key: 'total_orders',
      header: 'Orders',
      width: '90px',
      render: (p) => <span className="font-body text-sm">{p.stats.total_orders}</span>,
    },
    {
      key: 'approved_commission',
      header: 'Earned',
      width: '130px',
      render: (p) => <span className="font-body text-sm font-semibold">{formatCurrency(p.stats.approved_commission)}</span>,
    },
    {
      key: 'balance_due',
      header: 'Balance due',
      width: '130px',
      render: (p) => <span className="font-body text-sm font-semibold text-[var(--lito-gold)]">{formatCurrency(p.stats.balance_due)}</span>,
    },
  ]

  const page = meta?.page ?? filter.page
  const totalPages = meta?.total_pages ?? 1

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Percent className="w-6 h-6 text-[var(--lito-gold)]" />
            Affiliate Partners
          </h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
            {meta ? `${meta.total} partner${meta.total !== 1 ? 's' : ''}` : 'Manage affiliate partners and commission'}
          </p>
        </div>
        <Button skin="cms" size="sm" onClick={() => setShowCreateForm((v) => !v)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Add Partner
        </Button>
      </div>

      {showCreateForm && (
        <div className="cms-card p-5">
          <h3 className="font-body text-sm font-semibold mb-3.5">Onboard a new affiliate partner</h3>
          {createError && (
            <div className="cms-card border-[var(--s-danger)] p-3 mb-3">
              <p className="font-body text-sm text-[var(--s-danger)]">{createError}</p>
            </div>
          )}
          <form className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end" onSubmit={handleSubmit}>
            <div className="md:col-span-2">
              <label className="cms-label">Email <span className="text-[var(--s-danger)]">*</span></label>
              <input
                className="cms-input mt-1 w-full"
                type="email"
                placeholder="partner@example.com"
                value={email}
                onChange={(e) => { setEmail(e.target.value); clearCreateError() }}
              />
            </div>
            <div>
              <label className="cms-label">Name</label>
              <input
                className="cms-input mt-1 w-full"
                type="text"
                placeholder="Optional"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="cms-label">Commission % <span className="text-[var(--s-danger)]">*</span></label>
              <input
                className="cms-input mt-1 w-full"
                type="number"
                min={0}
                max={100}
                step="0.01"
                placeholder="e.g. 10"
                value={rateInput}
                onChange={(e) => { setRateInput(e.target.value); clearCreateError() }}
              />
            </div>
            <div className="md:col-span-4 flex justify-end gap-2 pt-1">
              <Button skin="cms" variant="secondary" size="sm" type="button" onClick={() => setShowCreateForm(false)}>
                Cancel
              </Button>
              <Button skin="cms" type="submit" size="sm" disabled={!canSubmit}>
                {isCreating ? 'Adding…' : 'Add Partner'}
              </Button>
            </div>
          </form>
        </div>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <SearchInput
          skin="cms"
          icon={<Search className="w-3.5 h-3.5" />}
          clearIcon={<X className="w-3.5 h-3.5" />}
          value={filter.search}
          onChange={(search) => setFilter({ search, page: 1 })}
          placeholder="Search by email…"
          className="w-64"
        />
      </div>

      {error && (
        <div className="cms-card border-[var(--s-danger)] p-3">
          <p className="font-body text-sm text-[var(--s-danger)]">{error}</p>
        </div>
      )}

      <div className="cms-card overflow-hidden">
        <DataTable
          data={partners}
          columns={columns}
          keyField="id"
          loading={isLoading}
          emptyTitle="No affiliate partners yet"
          emptyDescription="Add a partner above to start tracking attributed orders and commission"
          emptyIcon={<Percent />}
        />
      </div>

      {!isLoading && partners.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="font-body text-xs text-[var(--text-muted)]">
            Page {page} of {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              skin="cms"
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => setFilter({ page: page - 1 })}
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" />Prev
            </Button>
            <Button
              skin="cms"
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setFilter({ page: page + 1 })}
            >
              Next<ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
