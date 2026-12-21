// Number card used by the dashboard and the Accounting page (moved here from DashboardPageView so both share one look).
import { Skeleton } from '@litostudio/ui-cms'

export interface StatCardProps {
  icon: React.ElementType
  iconBg: string
  iconColor: string
  label: string
  value: number | string
  loading?: boolean
  /** Small muted line under the label, e.g. a change against last month. */
  note?: React.ReactNode
  /** Replaces the default 32px value size, for long money values. */
  valueClassName?: string
  testId?: string
}

export function StatCard({ icon: Icon, iconBg, iconColor, label, value, loading = false, note, valueClassName = 'text-[32px]', testId }: StatCardProps) {
  return (
    <div className="cms-card flex-1 min-w-[160px] px-6 py-5" data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {loading ? (
            <>
              <Skeleton className="h-7 w-16 mb-1" />
              <Skeleton className="h-3 w-24" />
            </>
          ) : (
            <>
              <div className={`font-display font-normal text-[var(--text-primary)] leading-none ${valueClassName}`}>
                {value}
              </div>
              <div className="font-body text-xs text-[var(--text-muted)] mt-1">{label}</div>
              {note && <div className="font-body text-[11px] text-[var(--text-muted)] mt-0.5">{note}</div>}
            </>
          )}
        </div>
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: iconBg }}
        >
          <Icon size={17} style={{ color: iconColor }} />
        </div>
      </div>
    </div>
  )
}
