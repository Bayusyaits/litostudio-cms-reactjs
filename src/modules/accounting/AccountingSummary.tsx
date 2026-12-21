// The four headline figures of a period, each against the period before. Used on the dashboard and the Accounting
// page, so both always show the same server-computed numbers.
import { AlertTriangle, Banknote, PackageCheck, RotateCcw, Wallet } from 'lucide-react'
import { StatCard } from '@/components/molecules/StatCard'
import { formatIdr } from '@/lib/utils'
import { DeltaBadge } from './DeltaBadge'
import { useAccountingSummary } from './useAccountingSummary'
import { MONEY_CLASS, rangeText, type RangeSel } from './accounting.format'

export function AccountingSummary({ range }: { range: RangeSel }) {
  const { data: s, isLoading, error } = useAccountingSummary(range)
  return (
    <section aria-label="Accounting summary" className="space-y-3">
      {s && <p className="font-body text-sm text-[var(--text-muted)]">{rangeText(s.from_date, s.to_date)}</p>}
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">Could not load the summary.</p>}
      {s?.truncated && (
        <p role="status" className="font-body text-xs text-[var(--s-draft-fg)] flex items-center gap-1.5">
          <AlertTriangle size={14} /> This period has more orders than can be summed at once. Figures cover the newest 10,000.
        </p>
      )}
      <div className="flex gap-4 flex-wrap">
        <StatCard testId="acct-income" loading={isLoading} icon={Wallet} iconBg="rgba(26,74,90,0.10)" iconColor="var(--lito-teal)"
          label="Income received" value={formatIdr(s?.income_received ?? 0)} valueClassName={MONEY_CLASS}
          note={s && <DeltaBadge now={s.income_received} before={s.previous.income_received} />} />
        <StatCard testId="acct-avg" loading={isLoading} icon={Banknote} iconBg="rgba(212,168,83,0.12)" iconColor="var(--lito-gold)"
          label="Average sale" value={formatIdr(s?.avg_sale ?? 0)} valueClassName={MONEY_CLASS}
          note={s && <DeltaBadge now={s.avg_sale} before={s.previous.avg_sale} />} />
        <StatCard testId="acct-items" loading={isLoading} icon={PackageCheck} iconBg="rgba(34,197,94,0.12)" iconColor="#22c55e"
          label="Items sold" value={s?.items_sold ?? 0} valueClassName={MONEY_CLASS}
          note={s && <DeltaBadge now={s.items_sold} before={s.previous.items_sold} />} />
        <StatCard testId="acct-refunds" loading={isLoading} icon={RotateCcw} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
          label="Refunds" value={formatIdr(s?.refunds ?? 0)} valueClassName={MONEY_CLASS}
          note={s && <DeltaBadge now={s.refunds} before={s.previous.refunds} inverse />} />
      </div>
    </section>
  )
}
