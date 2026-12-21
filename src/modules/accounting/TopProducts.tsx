// Best sellers of the period by amount (products, digital items, services, packages and projects alike).
import { Skeleton } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import type { TopProduct } from '@/services/accounting.service'
import { TYPE_LABEL } from './accounting.format'

export function TopProducts({ items, loading }: { items?: TopProduct[]; loading: boolean }) {
  return (
    <section aria-label="Top products" className="cms-card p-5 w-full lg:w-[340px] shrink-0">
      <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[var(--text-primary)]">Top products</h2>
      {loading ? (
        <div className="mt-4 space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>
      ) : !items?.length ? (
        <p className="font-body text-sm text-[var(--text-muted)] py-8 text-center">Nothing sold in this period.</p>
      ) : (
        <ol className="mt-3 space-y-3 list-none p-0 m-0">
          {items.map((t, i) => (
            <li key={`${t.type}:${t.name}`} className="flex items-center gap-3">
              <span className="font-display text-sm text-[var(--text-muted)] w-4">{i + 1}.</span>
              <div className="min-w-0 flex-1">
                <div className="font-body text-sm font-medium text-[var(--text-primary)] truncate" title={t.name}>{t.name}</div>
                <div className="font-body text-[11px] text-[var(--text-muted)]">{TYPE_LABEL[t.type]} - {t.quantity} sold</div>
              </div>
              <div className="font-body text-sm text-[var(--text-primary)] whitespace-nowrap">{formatIdr(t.amount)}</div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
