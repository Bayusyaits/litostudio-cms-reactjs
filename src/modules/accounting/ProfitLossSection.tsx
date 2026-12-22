// Profit and loss for the period: net sales, cost of goods, expenses and an estimated profit. Cost is the product's cost
// price on the day it was sold; items without one count as free, so the section says how much of the sales it covers.
import { Scale } from 'lucide-react'
import { DataTable, type DataTableColumn } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { useProfitLoss } from './useAccountingSummary'
import { DeltaBadge } from './DeltaBadge'
import type { RangeSel } from './accounting.format'

interface Line { key: string; label: string; amount: number; before?: number; inverse?: boolean; strong?: boolean; muted?: boolean }

const COLUMNS: DataTableColumn<Line>[] = [
  { key: 'label', header: 'Line', render: (r) => <span className={r.strong ? 'font-semibold' : r.muted ? 'text-[var(--text-muted)] pl-4' : ''}>{r.label}</span> },
  { key: 'amount', header: 'Amount', className: 'text-right whitespace-nowrap', headerClass: 'text-right', render: (r) => <span className={r.strong ? 'font-semibold' : ''}>{formatIdr(r.amount)}</span> },
  { key: 'change', header: 'Against previous period', className: 'text-right', headerClass: 'text-right',
    render: (r) => (r.before === undefined ? '' : <DeltaBadge now={r.amount} before={r.before} inverse={r.inverse} />) },
]

export function ProfitLossSection({ range }: { range: RangeSel }) {
  const { data: p, isLoading, error } = useProfitLoss(range)
  const lines: Line[] = !p ? [] : [
    { key: 'gross', label: 'Gross sales', amount: p.gross_sales },
    { key: 'discounts', label: 'Discounts', amount: -p.discounts },
    { key: 'refunds', label: 'Refunds', amount: -p.refunds },
    { key: 'net', label: 'Net sales', amount: p.net_sales, before: p.previous.net_sales, strong: true },
    { key: 'cogs', label: 'Cost of goods', amount: -p.cogs },
    { key: 'gross', label: 'Gross profit', amount: p.gross_profit, strong: true },
    { key: 'expenses', label: 'Expenses', amount: -p.expenses, before: -p.previous.expenses },
    ...p.expenses_by_category.map((c) => ({ key: `cat-${c.category}`, label: c.category, amount: -c.amount, muted: true })),
    { key: 'profit', label: p.margin_pct === null ? 'Estimated profit' : `Estimated profit (${p.margin_pct}% margin)`, amount: p.estimated_profit, before: p.previous.estimated_profit, strong: true },
  ]
  return (
    <section id="profit-loss" aria-label="Profit and loss" className="space-y-3 scroll-mt-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Profit and loss</h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
          Net sales minus cost of goods and recorded expenses. Tax and shipping collected are left out.
        </p>
      </div>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">Could not load profit and loss.</p>}
      {p && (p.cost_coverage_pct === null || p.cost_coverage_pct === 0) && (
        <p role="note" className="font-body text-xs text-[var(--text-muted)]">Cost of goods is not counted yet. Add a cost price to your products (Pricing step); it is counted for sales made from then on.</p>
      )}
      {p && p.cost_coverage_pct !== null && p.cost_coverage_pct > 0 && p.cost_coverage_pct < 100 && (
        <p role="note" className="font-body text-xs text-[var(--s-draft-fg)]">
          Cost prices are set for {p.cost_coverage_pct}% of item sales. Items without one count as free, so profit here may be higher than the real figure. Each sale keeps the cost price from the day it was made, so later edits do not change past profit.
        </p>
      )}
      {p?.truncated && <p role="status" className="font-body text-xs text-[var(--s-draft-fg)]">Some orders were not read; figures may be low. Narrow the period.</p>}
      <div className="cms-card overflow-hidden">
        <DataTable<Line> data={lines} columns={COLUMNS} keyField="key" loading={isLoading}
          emptyTitle="No sales or expenses in this period" emptyDescription="Orders and expenses dated in the period appear here." emptyIcon={<Scale />} />
      </div>
    </section>
  )
}
