/**
 * AddonInvoicePage — /settings/billing/addon-invoices/:id — one add-on invoice: what was bought, how it was paid,
 * and whether each feature is still on.
 */
import { formatIdr } from '@/lib/utils'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { addonBillingService, entitlementLabel, formatDateId } from '@litostudio/ui-cms'


export default function AddonInvoicePage() {
  const { id = '' } = useParams()
  const q = useQuery({ queryKey: ['addon-billing', 'invoice', id], queryFn: () => addonBillingService.invoice(id), enabled: !!id })
  const held = useQuery({ queryKey: ['addon-billing', 'entitlements'], queryFn: addonBillingService.entitlements })
  const inv = q.data

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--cms-main-bg)] px-6 py-8">
      <div className="max-w-3xl mx-auto space-y-4">
        <Link to="/settings/billing?tab=payment" className="inline-flex items-center gap-1 font-body text-sm text-[var(--text-muted)]"><ChevronLeft size={14} />Back to billing</Link>
        {q.isLoading && <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>}
        {q.isError && <p className="font-body text-sm text-[var(--sev-crit-fg)]">Could not load this invoice. Only owners and admins can view invoices.</p>}
        {inv && (
          <article className="cms-card p-6 space-y-5 font-body text-sm">
            <header>
              <h1 className="font-display text-2xl m-0">Invoice {inv.number}</h1>
              <p className="m-0 mt-1 text-[var(--text-muted)] capitalize">{inv.kind} · {inv.status} · due {formatDateId(inv.due_at)}</p>
            </header>

            <ul className="m-0 p-0 list-none divide-y divide-[var(--lito-border)]">
              {inv.items.map((it, i) => {
                const e = held.data?.find((h) => h.feature_key === it.product_key)
                return (
                  <li key={i} className="py-3 flex justify-between gap-3">
                    <div>
                      <div className="font-semibold">{it.description}{it.quantity > 1 ? ` × ${it.quantity}` : ''}</div>
                      {e && <div className="text-xs text-[var(--text-muted)]">{entitlementLabel(e)}</div>}
                    </div>
                    <div className="whitespace-nowrap">{formatIdr(it.amount)}</div>
                  </li>
                )
              })}
            </ul>

            <dl className="ml-auto max-w-xs space-y-1">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatIdr(inv.subtotal)}</dd></div>
              {inv.tax > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{formatIdr(inv.tax)}</dd></div>}
              <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatIdr(inv.total)}</dd></div>
            </dl>

            <section>
              <h2 className="font-semibold text-base m-0 mb-1">Payments</h2>
              {inv.payments.length === 0 ? <p className="m-0 text-[var(--text-muted)]">None yet.</p> : inv.payments.map((p) => (
                <div key={p.id} className="flex justify-between gap-3">
                  <span>{p.method === 'va' ? 'Virtual account' : 'Bank transfer'} · {p.status.replace(/_/g, ' ')}</span><span>{formatIdr(p.amount)}</span>
                </div>
              ))}
            </section>
            {inv.status === 'open' && <Link to="/settings/billing?tab=addons" className="cms-btn cms-btn-primary">Pay this invoice</Link>}
          </article>
        )}
      </div>
    </div>
  )
}
