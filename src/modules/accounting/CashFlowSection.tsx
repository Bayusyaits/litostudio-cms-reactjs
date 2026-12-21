// Money in and out per day or month. Cash basis: a payment counts on the day it was paid, a refund or expense on the day it
// happened. The app holds no bank balance, so it shows the change in cash, never an opening or closing balance.
import { useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, Scale } from 'lucide-react'
import { StatCard } from '@/components/molecules/StatCard'
import { formatIdr } from '@/lib/utils'
import { DeltaBadge } from './DeltaBadge'
import { useCashFlow } from './useAccountingSummary'
import { MONEY_CLASS, axisLabel, pointLabel, type RangeSel } from './accounting.format'

const HEIGHT = 140

export function CashFlowSection({ range }: { range: RangeSel }) {
  const { data: f, isLoading, error } = useCashFlow(range)
  const [active, setActive] = useState<number | null>(null)
  const points = f?.points ?? []
  const max = Math.max(...points.flatMap((p) => [p.money_in, p.refunds + p.expenses]), 0)
  const shown = active === null ? null : points[active]
  const step = Math.max(1, Math.ceil(points.length / 12))
  const out = f ? f.refunds + f.expenses : 0
  return (
    <section id="cash-flow" aria-label="Cash flow" className="space-y-3 scroll-mt-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Cash flow</h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
          Counted on the day money moved: orders when paid, refunds and expenses when they happened. No bank balance is kept, so only the change is shown.
        </p>
      </div>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">Could not load cash flow.</p>}
      <div className="flex gap-4 flex-wrap">
        <StatCard testId="cf-in" loading={isLoading} icon={ArrowDownToLine} iconBg="rgba(34,197,94,0.12)" iconColor="#22c55e"
          label="Money in" value={formatIdr(f?.money_in ?? 0)} valueClassName={MONEY_CLASS} note={f && <DeltaBadge now={f.money_in} before={f.previous.money_in} />} />
        <StatCard testId="cf-out" loading={isLoading} icon={ArrowUpFromLine} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
          label="Money out" value={formatIdr(out)} valueClassName={MONEY_CLASS}
          note={f && <><span className="block mb-1">Refunds {formatIdr(f.refunds)}, expenses {formatIdr(f.expenses)}</span><DeltaBadge now={out} before={f.previous.out} inverse /></>} />
        <StatCard testId="cf-net" loading={isLoading} icon={Scale} iconBg="rgba(26,74,90,0.10)" iconColor="var(--lito-teal)"
          label="Net change in cash" value={formatIdr(f?.net ?? 0)} valueClassName={MONEY_CLASS} note={f && <DeltaBadge now={f.net} before={f.previous.net} />} />
      </div>
      {!isLoading && max > 0 && (
        <div className="cms-card p-5 relative" onMouseLeave={() => setActive(null)}>
          {shown && (
            <div role="status" className="absolute top-3 right-4 z-10 rounded-lg border border-[var(--lito-border)] bg-[var(--cms-card-bg)] px-3 py-1.5 shadow-sm">
              <div className="font-body text-xs font-semibold text-[var(--text-primary)]">{pointLabel(f!.unit, shown.key)}</div>
              <div className="font-body text-[11px] text-[var(--text-muted)]">In {formatIdr(shown.money_in)}, out {formatIdr(shown.refunds + shown.expenses)}, net {formatIdr(shown.net)}</div>
            </div>
          )}
          <div className="flex gap-4 mb-3 font-body text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#22c55e]" />Money in</span>
            <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[var(--s-danger)]" />Money out</span>
          </div>
          <div role="list" aria-label="Cash in and out by period" className="flex items-end gap-1.5" style={{ height: HEIGHT }}>
            {points.map((p, i) => (
              <div key={p.key} role="listitem" tabIndex={0} aria-label={`${pointLabel(f!.unit, p.key)}: in ${formatIdr(p.money_in)}, out ${formatIdr(p.refunds + p.expenses)}`}
                className="flex-1 min-w-[6px] h-full flex items-end gap-px outline-none" onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
                <span className="flex-1 rounded-t" style={{ height: `${(p.money_in / max) * 100}%`, background: '#22c55e', opacity: active === null || active === i ? 1 : 0.45 }} />
                <span className="flex-1 rounded-t" style={{ height: `${((p.refunds + p.expenses) / max) * 100}%`, background: 'var(--s-danger)', opacity: active === null || active === i ? 1 : 0.45 }} />
              </div>
            ))}
          </div>
          <div aria-hidden className="flex gap-1.5 mt-2">
            {points.map((p, i) => <span key={p.key} className="flex-1 min-w-[6px] text-center font-body text-[11px] text-[var(--text-muted)] whitespace-nowrap">{i % step === 0 ? axisLabel(f!.unit, p.key) : ''}</span>)}
          </div>
        </div>
      )}
      {!isLoading && !error && max === 0 && <p className="font-body text-sm text-[var(--text-muted)]">No money moved in this period.</p>}
    </section>
  )
}
