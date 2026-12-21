// How often sales go wrong in the period: returns, refunds, complaints and warranty claims, each against the period before.
import { AlertTriangle, MessageSquareWarning, PackageX, RotateCcw, ShieldCheck } from 'lucide-react'
import { StatCard } from '@/components/molecules/StatCard'
import { DeltaBadge } from './DeltaBadge'
import { useQuality } from './useAccountingSummary'
import type { RangeSel } from './accounting.format'

const pct = (n: number | null | undefined) => (n === null || n === undefined ? '-' : `${n}%`)

export function QualitySection({ range }: { range: RangeSel }) {
  const { data: q, isLoading, error } = useQuality(range)
  return (
    <section id="quality" aria-label="Returns and complaints" className="space-y-3 scroll-mt-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Returns and complaints</h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
          Return rate is returns over orders placed in the period. Refund rate is refunds over income received. Complaints and warranty claims come from FreelanceFlow projects.
        </p>
      </div>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">Could not load returns and complaints.</p>}
      {q?.truncated && (
        <p role="status" className="font-body text-xs text-[var(--s-draft-fg)] flex items-center gap-1.5"><AlertTriangle size={14} /> Some records were not read; figures may be low. Narrow the period.</p>
      )}
      <div className="flex gap-4 flex-wrap">
        <StatCard testId="q-return-rate" loading={isLoading} icon={PackageX} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
          label="Return rate" value={pct(q?.return_rate)} note={q && <><span className="block mb-1">{q.returns.total} returns, {q.returns.open} still open</span>
            {q.return_rate !== null && <DeltaBadge now={q.return_rate} before={q.previous.return_rate ?? 0} inverse />}</>} />
        <StatCard testId="q-refund-rate" loading={isLoading} icon={RotateCcw} iconBg="rgba(212,168,83,0.12)" iconColor="var(--lito-gold)"
          label="Refund rate" value={pct(q?.refund_rate)} note={q && q.refund_rate !== null && <DeltaBadge now={q.refund_rate} before={q.previous.refund_rate ?? 0} inverse />} />
        <StatCard testId="q-complaints" loading={isLoading} icon={MessageSquareWarning} iconBg="rgba(212,168,83,0.08)" iconColor="var(--lito-gold-deep)"
          label="Complaints" value={q?.complaints.total ?? 0} note={q && <><span className="block mb-1">{q.complaints.open} open{q.complaints.avg_resolution_days !== null ? `, ${q.complaints.avg_resolution_days} days to resolve` : ''}</span>
            <DeltaBadge now={q.complaints.total} before={q.previous.complaints} inverse /></>} />
        <StatCard testId="q-warranty" loading={isLoading} icon={ShieldCheck} iconBg="rgba(26,74,90,0.10)" iconColor="var(--lito-teal)"
          label="Warranty claims" value={q?.warranty_claims.total ?? 0} note={q && `${q.warranty_claims.open} open`} />
      </div>
      {!!q?.returns.top_reasons.length && (
        <div className="cms-card p-5">
          <h3 className="font-display text-sm font-bold uppercase tracking-wide text-[var(--text-primary)]">Top return reasons</h3>
          <ol className="mt-3 space-y-1.5 list-none p-0 m-0">
            {q.returns.top_reasons.map((r) => (
              <li key={r.reason} className="flex items-center justify-between gap-3 font-body text-sm text-[var(--text-primary)]">
                <span className="truncate" title={r.reason}>{r.reason}</span>
                <span className="text-[var(--text-muted)] whitespace-nowrap">{r.count} {r.count === 1 ? 'return' : 'returns'}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
