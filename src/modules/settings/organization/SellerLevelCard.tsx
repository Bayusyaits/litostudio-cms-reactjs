// The store's seller level (New, Rising, Trusted, Top Seller) and what is left for the next one.
import { useQuery } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { levelsService, type LevelRow } from '@/services/levels.service'
import { formatMoney } from '@/lib/utils'

const LABELS: Record<string, string> = {
  orders_completed: 'Completed orders (90 days)', sales_idr: 'Sales (90 days)', cancel_rate: 'Cancellation rate',
  return_rate: 'Return rate', chat_response_rate: 'Chats answered within 12 hours (30 days)', rating_avg: 'Average rating', rating_count: 'Number of ratings',
}
const PERCENT = new Set(['cancel_rate', 'return_rate', 'chat_response_rate'])

const show = (metric: string, v: number | null) =>
  v === null ? 'no data' : metric === 'sales_idr' ? formatMoney(v, 'IDR') : PERCENT.has(metric) ? `${v}%` : String(v)

function Row({ r }: { r: LevelRow }) {
  const goal = r.min !== undefined ? `at least ${show(r.metric, r.min)}` : `at most ${show(r.metric, r.max ?? 0)}`
  return (
    <li className="flex items-center justify-between gap-3 py-2 border-t border-[var(--lito-border)] first:border-t-0">
      <span className="font-body text-sm text-[var(--text-primary)]">{LABELS[r.metric] ?? r.metric}</span>
      <span className="flex items-center gap-2 font-body text-xs text-[var(--text-muted)]">
        {show(r.metric, r.value)} / {goal}
        {r.met ? <Check className="w-4 h-4 text-[var(--s-success,var(--lito-teal))]" aria-label="Met" /> : <X className="w-4 h-4 text-[var(--s-danger)]" aria-label="Not met" />}
      </span>
    </li>
  )
}

export function SellerLevelCard() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['seller-level'], queryFn: levelsService.seller, staleTime: 10 * 60_000 })
  if (isLoading || isError || !data) return null
  return (
    <section aria-label="Seller level" className="cms-card p-5">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="m-0 font-heading text-lg text-[var(--text-primary)]">Seller level</h2>
        <span className="px-3 py-1 rounded-full bg-[var(--lito-gold-deep)] text-white font-body text-xs font-semibold">{data.tier.label}</span>
      </div>
      {data.tier.benefits.length > 0 && (
        <ul className="m-0 mt-3 pl-5 font-body text-sm text-[var(--text-primary)]">{data.tier.benefits.map((b) => <li key={b.text}>{b.text}</li>)}</ul>
      )}
      {data.next ? (
        <>
          <p className="m-0 mt-4 font-body text-sm text-[var(--text-muted)]">To reach {data.next.label}:</p>
          <ul className="list-none m-0 mt-1 p-0">{data.next.progress.map((r) => <Row key={r.metric} r={r} />)}</ul>
        </>
      ) : (
        <p className="m-0 mt-4 font-body text-sm text-[var(--text-muted)]">Your store is at the highest level.</p>
      )}
      <p className="m-0 mt-3 font-body text-xs text-[var(--text-muted)]">Numbers refresh every few hours.</p>
    </section>
  )
}
