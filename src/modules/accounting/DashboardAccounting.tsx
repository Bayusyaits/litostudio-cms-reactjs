// The dashboard's sales overview: headline figures, revenue by day or month, best sellers, profit and recent orders for a
// period. Every number is the server's, the same as on the Accounting page. Hidden when the account is not allowed to use
// accounting (403 for a viewer, 402 for a plan without the store); any other failure still shows the summary's own error line.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Landmark, MessageSquareWarning, PackageX, Receipt, TrendingUp } from 'lucide-react'
import { isHttpError } from '@litostudio/ui-cms'
import { StatCard } from '@/components/molecules/StatCard'
import { formatIdr } from '@/lib/utils'
import { AccountingSummary } from './AccountingSummary'
import { PeriodSelect } from './PeriodSelect'
import { RevenueChart } from './RevenueChart'
import { TopProducts } from './TopProducts'
import { RecentTransactions } from './RecentTransactions'
import { DeltaBadge } from './DeltaBadge'
import { useAccountingSummary, useProfitLoss, useQuality } from './useAccountingSummary'
import { MONEY_CLASS, type RangeSel } from './accounting.format'

export function DashboardAccounting() {
  const [range, setRange] = useState<RangeSel>({ period: 'month' })
  const summary = useAccountingSummary(range)
  const pl = useProfitLoss(range)
  const quality = useQuality(range)
  const error = summary.error
  if (isHttpError(error) && (error.status === 402 || error.status === 403)) return null
  const s = summary.data
  const p = pl.data
  const q = quality.data
  // The dashboard only offers presets, so the Accounting page opens on the same one.
  const to = (hash: string) => `/accounting?period=${range.period}#${hash}`
  return (
    <div className="mb-6 space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Sales overview</h2>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Income, best sellers and profit for the period you pick.</p>
        </div>
        <PeriodSelect value={range} onChange={setRange} />
      </div>

      <AccountingSummary range={range} />

      <div className="flex gap-4 flex-wrap items-stretch">
        <RevenueChart trend={s?.trend} total={s?.income_received ?? 0} loading={summary.isLoading} />
        <TopProducts items={s?.top_products} loading={summary.isLoading} />
      </div>

      <div className="flex gap-4 flex-wrap">
        <Link to={to('profit-loss')} className="flex flex-1 min-w-[160px] no-underline" aria-label="Net sales, open profit and loss">
          <StatCard testId="dash-net-sales" loading={pl.isLoading} icon={TrendingUp} iconBg="rgba(212,168,83,0.12)" iconColor="var(--lito-gold)"
            label="Net sales" value={formatIdr(p?.net_sales ?? 0)} valueClassName={MONEY_CLASS} note={p && <DeltaBadge now={p.net_sales} before={p.previous.net_sales} />} />
        </Link>
        <Link to={to('expenses')} className="flex flex-1 min-w-[160px] no-underline" aria-label="Expenses, open expenses">
          <StatCard testId="dash-expenses" loading={pl.isLoading} icon={Receipt} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
            label="Expenses" value={formatIdr(p?.expenses ?? 0)} valueClassName={MONEY_CLASS} note={p && <DeltaBadge now={p.expenses} before={p.previous.expenses} inverse />} />
        </Link>
        <Link to={to('profit-loss')} className="flex flex-1 min-w-[160px] no-underline" aria-label="Estimated profit, open profit and loss">
          <StatCard testId="dash-profit" loading={pl.isLoading} icon={Landmark} iconBg="rgba(34,197,94,0.12)" iconColor="#22c55e"
            label="Estimated profit" value={formatIdr(p?.estimated_profit ?? 0)} valueClassName={MONEY_CLASS}
            note={p && <DeltaBadge now={p.estimated_profit} before={p.previous.estimated_profit} />} />
        </Link>
      </div>

      <div className="flex gap-4 flex-wrap">
        <Link to={to('quality')} className="flex flex-1 min-w-[160px] no-underline" aria-label="Return rate, open returns and complaints">
          <StatCard testId="dash-return-rate" loading={quality.isLoading} icon={PackageX} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
            label="Return rate" value={q?.return_rate == null ? '-' : `${q.return_rate}%`} valueClassName={MONEY_CLASS}
            note={q && q.return_rate !== null && <DeltaBadge now={q.return_rate} before={q.previous.return_rate ?? 0} inverse />} />
        </Link>
        <Link to={to('quality')} className="flex flex-1 min-w-[160px] no-underline" aria-label="Open complaints, returns and complaints">
          <StatCard testId="dash-complaints" loading={quality.isLoading} icon={MessageSquareWarning} iconBg="rgba(212,168,83,0.08)" iconColor="var(--lito-gold-deep)"
            label="Open complaints" value={q?.complaints.open ?? 0} valueClassName={MONEY_CLASS} note={q && `${q.complaints.total} in this period`} />
        </Link>
      </div>

      <RecentTransactions range={range} seeAll={to('history')} />
      <Link to={`/accounting?period=${range.period}`} className="inline-flex items-center gap-1 font-body text-xs text-[var(--lito-gold-deep)] no-underline font-medium">
        Open accounting <ArrowRight size={12} />
      </Link>
    </div>
  )
}
