// Income received per day or month as bars. Hover or focus a bar for its figure.
import { useState } from 'react'
import { Skeleton } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import type { AccountingSummary } from '@/services/accounting.service'
import { axisLabel, pointLabel } from './accounting.format'

const HEIGHT = 160

export function RevenueChart({ trend, total, loading }: { trend?: AccountingSummary['trend']; total: number; loading: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  const points = trend?.points ?? []
  const max = Math.max(...points.map((p) => p.amount), 0)
  const shown = active === null ? null : points[active]
  // About twelve axis labels at most, whatever the range.
  const step = Math.max(1, Math.ceil(points.length / 12))

  return (
    <section aria-label="Revenue" className="cms-card p-5 flex-1 min-w-[320px]">
      <div className="font-body text-xs text-[var(--text-muted)]">Income received</div>
      {loading ? <Skeleton className="h-8 w-40 mt-1" /> : <div className="font-display text-[28px] text-[var(--text-primary)] leading-tight mt-0.5">{formatIdr(total)}</div>}

      {!loading && max === 0 ? (
        <p className="font-body text-sm text-[var(--text-muted)] py-10 text-center">No income received in this period.</p>
      ) : (
        <div className="relative mt-4" onMouseLeave={() => setActive(null)}>
          {shown && (
            <div role="status" className="absolute -top-1 right-0 z-10 rounded-lg border border-[var(--lito-border)] bg-[var(--cms-card-bg)] px-3 py-1.5 shadow-sm">
              <div className="font-body text-xs font-semibold text-[var(--text-primary)]">{formatIdr(shown.amount)}</div>
              <div className="font-body text-[11px] text-[var(--text-muted)]">{pointLabel(trend!.unit, shown.key)} - {shown.orders} paid</div>
            </div>
          )}
          <div role="list" aria-label="Income received by period" className="flex items-end gap-1.5" style={{ height: HEIGHT }}>
            {points.map((p, i) => (
              <div
                key={p.key} role="listitem" tabIndex={0} aria-label={`${pointLabel(trend!.unit, p.key)}: ${formatIdr(p.amount)}`}
                className="flex-1 min-w-[4px] rounded-md outline-none transition-colors"
                style={{
                  height: `${max ? Math.max((p.amount / max) * 100, p.amount ? 3 : 1.5) : 0}%`,
                  background: active === i ? 'var(--lito-gold)' : 'var(--lito-border)',
                }}
                onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              />
            ))}
          </div>
          <div aria-hidden className="flex gap-1.5 mt-2">
            {points.map((p, i) => (
              <span key={p.key} className="flex-1 min-w-[4px] text-center font-body text-[11px] text-[var(--text-muted)] whitespace-nowrap overflow-visible">
                {i % step === 0 ? axisLabel(trend!.unit, p.key) : ''}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
