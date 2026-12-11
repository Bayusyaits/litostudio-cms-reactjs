/**
 * BillingHistoryPage — /settings/billing — payment history for the workspace's plan and the add-ons it includes.
 * Add-ons are billed through the plan (no standalone add-on payments exist), so each row lists the add-ons that plan covers.
 * Source: GET /api/v1/cms/billing/payments/history (owner/admin).
 */
import { formatIdr } from '@/lib/utils'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { planPaymentService } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import type { PlanPayment, PlanPaymentStatus } from '@litostudio/ui-cms'
import { STATUS } from './paymentStatus'
import { PendingPlanNotice, PlanComparison, UsagePanel } from './PlanDetails'

const PAGE_SIZE = 20
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

// "List Plan" is first and the default: every "View plan and billing" link in the CMS lands there.
const TABS = [{ value: 'plans', label: 'List Plan' }, { value: 'payment', label: 'Payment' }] as const

const FILTERS: { value: PlanPaymentStatus | ''; label: string }[] = [
  { value: '', label: 'All' }, { value: 'paid', label: 'Paid' }, { value: 'pending', label: 'Awaiting payment' },
  { value: 'awaiting_verification', label: 'Verifying' }, { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' }, { value: 'rejected', label: 'Rejected' }, { value: 'failed', label: 'Failed' },
]

function Row({ p }: { p: PlanPayment }) {
  const st = STATUS[p.status]
  const open = p.status === 'pending' || p.status === 'awaiting_verification'
  return (
    <tr className="border-t border-[var(--lito-border)] align-top">
      <td className="py-3 pr-4 font-body text-sm whitespace-nowrap">{date(p.created_at)}</td>
      <td className="py-3 pr-4">
        <div className="font-body text-sm font-semibold capitalize text-[var(--text-primary)]">{p.plan_key} plan · {p.billing_period}</div>
        <div className="font-mono text-[11px] text-[var(--text-muted)]">{p.invoice_number}</div>
        {!!p.addons?.length && <div className="font-body text-xs text-[var(--text-muted)] mt-1">Add-ons: {p.addons.join(', ')}</div>}
      </td>
      <td className="py-3 pr-4 font-body text-sm whitespace-nowrap">{p.method === 'va' ? 'Virtual account' : 'Bank transfer'}</td>
      <td className="py-3 pr-4 font-body text-sm font-semibold whitespace-nowrap">
        {formatIdr(p.amount_total)}
        {p.tax_amount > 0 && <div className="font-body text-[11px] font-normal text-[var(--text-muted)]">incl. PPN {formatIdr(p.tax_amount)}</div>}
      </td>
      <td className="py-3 pr-4 whitespace-nowrap">
        <span className={`inline-block px-2 py-[2px] rounded-full text-xs font-semibold ${st.cls}`}>{st.label}</span>
        {p.status === 'rejected' && p.reject_reason && <div className="font-body text-xs text-[var(--text-muted)] mt-1 max-w-[220px] whitespace-normal">{p.reject_reason}</div>}
      </td>
      <td className="py-3 font-body text-sm whitespace-nowrap">
        {p.status === 'paid' ? date(p.paid_at) : open ? <Link to="/onboarding/payment" className="underline font-semibold">Continue</Link> : '—'}
      </td>
      <td className="py-3 pl-4 font-body text-sm whitespace-nowrap"><Link to={`/settings/billing/invoices/${p.id}`} className="underline font-semibold">Invoice</Link></td>
    </tr>
  )
}

/** `embedded`: shown inside another page, which already pads and scrolls it. */
export default function BillingHistoryPage({ embedded }: { embedded?: boolean }) {
  const [status, setStatus] = useState<PlanPaymentStatus | ''>('')
  const [page, setPage] = useState(0)
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'payment' ? 'payment' : 'plans'
  const q = useQuery({
    queryKey: ['plan-payment', 'history', status, page],
    queryFn: () => planPaymentService.getHistory({ status: status || undefined, limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    placeholderData: (prev) => prev,
  })
  const subQ = useQuery({ queryKey: ['subscription'], queryFn: planPaymentService.getSubscription, staleTime: 60_000 })
  const rows = q.data?.data ?? []
  const total = q.data?.meta.total ?? 0
  const sub = subQ.data
  const isOwner = useAuthStore((s) => s.user?.org_role) === 'owner'

  return (
    <div className={embedded ? undefined : 'flex-1 min-h-0 overflow-y-auto bg-[var(--cms-main-bg)] px-6'}>
      <div className="max-w-5xl mx-auto space-y-6 py-8">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl text-[var(--text-primary)] m-0">Billing &amp; payment history</h1>
            <p className="font-body text-sm text-[var(--text-muted)] m-0 mt-1">Your plan, what it includes, and your payments.</p>
          </div>
          {sub && (
            <div className="cms-card px-4 py-3 text-right">
              <div className="font-body text-xs text-[var(--text-muted)]">Current plan</div>
              <div className="font-body text-sm font-semibold capitalize">{sub.plan} · {sub.status}</div>
              {sub.plan_expires_at && <div className="font-body text-xs text-[var(--text-muted)]">Renews / ends {date(sub.plan_expires_at)}</div>}
            </div>
          )}
        </header>

        {sub?.shared && (
          <div role="status" className="cms-card px-4 py-3 font-body text-sm">
            This organization is covered by the <strong className="capitalize">{sub.shared.plan}</strong> plan of {sub.shared.from}. Limits are shared between them, and the plan is paid and changed there.
          </div>
        )}

        {sub && sub.open_payment && (
          <div role="status" className="cms-card px-4 py-3 flex items-center justify-between gap-3 font-body text-sm">
            <span>{sub.open_payment.status === 'pending' ? `Waiting for your ${sub.open_payment.plan_key} payment (${formatIdr(sub.open_payment.amount_total)}).` : `Your ${sub.open_payment.plan_key} transfer is awaiting verification.`}</span>
            <Link to={`/onboarding/payment?plan=${encodeURIComponent(sub.open_payment.plan_key)}`} className="underline font-semibold">{sub.open_payment.status === 'pending' ? 'Pay now' : 'View'}</Link>
          </div>
        )}

        {sub?.pending_plan && <PendingPlanNotice plan={sub.pending_plan} endsAt={date(sub.plan_expires_at)} canCancel={isOwner} />}

        <div role="tablist" aria-label="Billing" className="flex gap-6 border-b border-[var(--lito-border)]">
          {TABS.map((t) => (
            <button key={t.value} type="button" role="tab" id={`billing-tab-${t.value}`} aria-selected={tab === t.value} aria-controls="billing-panel"
              onClick={() => setParams(t.value === 'plans' ? {} : { tab: t.value }, { replace: true })}
              className={['pb-2 -mb-px font-body text-sm font-semibold border-b-2', tab === t.value ? 'border-[var(--lito-teal)] text-[var(--text-primary)]' : 'border-transparent text-[var(--text-muted)]'].join(' ')}>
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="billing-panel" aria-labelledby={`billing-tab-${tab}`} className="space-y-6">
          {tab === 'plans' ? (
            <>
              <UsagePanel />
              {sub && <PlanComparison currentPlan={sub.shared?.plan ?? sub.plan} lapsed={!sub.shared && sub.status !== 'active'} canSwitch={isOwner && !sub.shared} />}
            </>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
                {FILTERS.map((f) => (
                  <button key={f.value} type="button" aria-pressed={status === f.value} onClick={() => { setStatus(f.value); setPage(0) }}
                    className={['px-3 py-1 rounded-full text-xs font-semibold border', status === f.value ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10' : 'border-[var(--lito-border)]'].join(' ')}>
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="cms-card p-5 overflow-x-auto">
                {q.isLoading ? <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>
                  : q.isError ? <p className="font-body text-sm text-[var(--sev-crit-fg)]">Could not load payment history. Only owners and admins can view it.</p>
                  : rows.length === 0 ? <p className="font-body text-sm text-[var(--text-muted)]">No payments yet.</p>
                  : (
                    <table className="w-full min-w-[640px] text-left">
                      <thead>
                        <tr className="font-body text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                          <th className="pb-2 pr-4 font-semibold">Date</th><th className="pb-2 pr-4 font-semibold">Plan &amp; add-ons</th>
                          <th className="pb-2 pr-4 font-semibold">Method</th><th className="pb-2 pr-4 font-semibold">Amount</th>
                          <th className="pb-2 pr-4 font-semibold">Status</th><th className="pb-2 font-semibold">Paid on</th><th className="pb-2 pl-4 font-semibold">Invoice</th>
                        </tr>
                      </thead>
                      <tbody>{rows.map((p) => <Row key={p.id} p={p} />)}</tbody>
                    </table>
                  )}
              </div>

              {total > PAGE_SIZE && (
                <div className="flex items-center justify-between font-body text-sm">
                  <span className="text-[var(--text-muted)]">{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}</span>
                  <div className="flex gap-2">
                    <button type="button" disabled={page === 0} onClick={() => setPage((n) => n - 1)} className="px-3 py-1 rounded-md border border-[var(--lito-border)] disabled:opacity-40">Previous</button>
                    <button type="button" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage((n) => n + 1)} className="px-3 py-1 rounded-md border border-[var(--lito-border)] disabled:opacity-40">Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
