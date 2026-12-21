// The latest orders of the period, for the dashboard. The full list, filters and exports live on the Accounting page.
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Receipt } from 'lucide-react'
import { Badge, DataTable, type DataTableColumn } from '@litostudio/ui-cms'
import { accountingService, type AccountingRow } from '@/services/accounting.service'
import { formatIdr } from '@/lib/utils'
import { SETTLEMENT, rangeKey, rangeParams, rangeValid, wibDate, type RangeSel } from './accounting.format'

const COLUMNS: DataTableColumn<AccountingRow>[] = [
  { key: 'customer', header: 'Customer', render: (r) => <span className="font-medium">{r.customer}</span> },
  { key: 'invoice', header: 'Invoice' },
  { key: 'date', header: 'Date', render: (r) => wibDate(r.date) },
  { key: 'items', header: 'Items', render: (r) => <span className="block max-w-[220px] truncate" title={r.items}>{r.items}</span> },
  { key: 'total', header: 'Total', className: 'text-right whitespace-nowrap', headerClass: 'text-right', render: (r) => formatIdr(r.total) },
  { key: 'settlement', header: 'Payment', className: 'text-right', headerClass: 'text-right', render: (r) => <Badge variant={SETTLEMENT[r.settlement].variant}>{SETTLEMENT[r.settlement].label}</Badge> },
]

export function RecentTransactions({ range, seeAll }: { range: RangeSel; seeAll: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['accounting', 'recent', rangeKey(range)],
    queryFn: () => accountingService.getTransactions({ ...rangeParams(range), page: 1, page_size: 5 }),
    enabled: rangeValid(range), staleTime: 30_000,
  })
  return (
    <section aria-label="Recent transactions" className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[var(--text-primary)]">Recent transactions</h2>
        <Link to={seeAll} className="font-body text-xs text-[var(--text-muted)] underline">See all</Link>
      </div>
      <div className="cms-card overflow-hidden">
        <DataTable<AccountingRow> data={data?.rows ?? []} columns={COLUMNS} keyField="id" loading={isLoading}
          emptyTitle="No orders in this period" emptyDescription="Orders placed in the period appear here." emptyIcon={<Receipt />} />
      </div>
    </section>
  )
}
