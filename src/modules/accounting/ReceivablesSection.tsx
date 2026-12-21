// What customers still owe: live orders that are not paid yet, aged by days since they were placed.
// Not limited to the period picked above, because an unpaid order stays owed until it is paid or cancelled.
import { AlertTriangle, HandCoins, Hourglass } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@litostudio/ui-cms'
import { StatCard } from '@/components/molecules/StatCard'
import { formatIdr } from '@/lib/utils'
import type { AgeBucket, Receivables } from '@/services/accounting.service'
import { useReceivables } from './useAccountingSummary'
import { MONEY_CLASS } from './accounting.format'
import { AGE_COLUMNS } from './ageColumns'

type Owed = Receivables['oldest'][number]

const OWED_COLUMNS: DataTableColumn<Owed>[] = [
  { key: 'invoice', header: 'Invoice' },
  { key: 'customer', header: 'Customer' },
  { key: 'date', header: 'Placed' },
  { key: 'days', header: 'Days owed', className: 'text-right', headerClass: 'text-right' },
  { key: 'total', header: 'Amount', className: 'text-right whitespace-nowrap', headerClass: 'text-right', render: (r) => formatIdr(r.total) },
]

export function ReceivablesSection() {
  const { data: r, isLoading, error } = useReceivables()
  const old = r?.buckets.filter((b) => b.key === '61-90' || b.key === '90+').reduce((s, b) => s + b.amount, 0) ?? 0
  return (
    <section id="receivables" aria-label="Receivables" className="space-y-3 scroll-mt-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Receivables</h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Orders customers have not paid yet, as of today. Not limited to the period above.</p>
      </div>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">Could not load receivables.</p>}
      {r?.truncated && <p role="status" className="font-body text-xs text-[var(--s-draft-fg)] flex items-center gap-1.5"><AlertTriangle size={14} /> Only the oldest 10,000 unpaid orders are counted.</p>}
      <div className="flex gap-4 flex-wrap">
        <StatCard testId="rec-total" loading={isLoading} icon={HandCoins} iconBg="rgba(212,168,83,0.12)" iconColor="var(--lito-gold)"
          label="Owed by customers" value={formatIdr(r?.total ?? 0)} valueClassName={MONEY_CLASS} note={r && `${r.count} unpaid orders`} />
        <StatCard testId="rec-old" loading={isLoading} icon={Hourglass} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
          label="Owed over 60 days" value={formatIdr(old)} valueClassName={MONEY_CLASS} note="Chase these first" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(260px,1fr)_2fr]">
        <div className="cms-card overflow-hidden">
          <DataTable<AgeBucket> data={r?.buckets ?? []} columns={AGE_COLUMNS} keyField="key" loading={isLoading} emptyTitle="Nothing owed" emptyDescription="Unpaid orders appear here." />
        </div>
        <div className="cms-card overflow-hidden" aria-label="Longest unpaid orders">
          <DataTable<Owed> data={r?.oldest ?? []} columns={OWED_COLUMNS} keyField="id" loading={isLoading} emptyTitle="No unpaid orders" emptyDescription="Customers are all paid up." />
        </div>
      </div>
    </section>
  )
}
