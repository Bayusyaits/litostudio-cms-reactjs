/**
 * BillingHistoryPage — /settings/billing — payment history for the workspace's plan and the add-ons it includes.
 * Add-ons are billed through the plan (no standalone add-on payments exist), so each row lists the add-ons that plan covers.
 * Source: GET /api/v1/cms/billing/payments/history (owner/admin).
 */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, getErrorMessage, orgService, planPaymentService, useToast } from '@litostudio/ui-cms'
import type { PlanOption } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import type { PlanPayment, PlanPaymentStatus } from '@litostudio/ui-cms'

const PAGE_SIZE = 20
const idr = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

const STATUS: Record<PlanPaymentStatus, { label: string; cls: string }> = {
  paid: { label: 'Paid', cls: 'text-[var(--s-pub-fg)] bg-[var(--s-pub-bg)]' },
  pending: { label: 'Awaiting payment', cls: 'text-[var(--sev-med-fg)] bg-[var(--sev-med-bg)]' },
  awaiting_verification: { label: 'Verifying transfer', cls: 'text-[var(--s-sched-fg)] bg-[var(--s-sched-bg)]' },
  expired: { label: 'Expired', cls: 'text-[var(--s-arch-fg)] bg-[var(--s-arch-bg)]' },
  cancelled: { label: 'Cancelled', cls: 'text-[var(--s-arch-fg)] bg-[var(--s-arch-bg)]' },
  failed: { label: 'Failed', cls: 'text-[var(--sev-crit-fg)] bg-[var(--sev-crit-bg)]' },
  rejected: { label: 'Rejected', cls: 'text-[var(--sev-crit-fg)] bg-[var(--sev-crit-bg)]' },
}
const FILTERS: { value: PlanPaymentStatus | ''; label: string }[] = [
  { value: '', label: 'All' }, { value: 'paid', label: 'Paid' }, { value: 'pending', label: 'Awaiting payment' },
  { value: 'awaiting_verification', label: 'Verifying' }, { value: 'expired', label: 'Expired' },
  { value: 'cancelled', label: 'Cancelled' }, { value: 'rejected', label: 'Rejected' }, { value: 'failed', label: 'Failed' },
]

function PlanSwitcher({ currentPlan, pendingPlan, lapsed }: { currentPlan: string; pendingPlan: string | null; lapsed: boolean }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const plansQ = useQuery({ queryKey: ['billing', 'plans'], queryFn: orgService.getPlans, staleTime: 5 * 60_000 })
  const change = useMutation({
    mutationFn: (key: string | null) => planPaymentService.changePlan(key),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['subscription'] })
      if (r.action === 'pay') navigate(`/onboarding/payment?plan=${encodeURIComponent(r.plan_key ?? '')}`)
      else if (r.action === 'scheduled') toast.show({ message: `Switch to ${r.plan_key} scheduled for the end of your current period`, variant: 'success' })
      else toast.show({ message: 'Scheduled plan change cancelled', variant: 'info' })
    },
    onError: (e) => toast.show({ message: 'Could not change plan', description: getErrorMessage(e), variant: 'error' }),
  })
  const plans = (plansQ.data ?? []) as PlanOption[]
  return (
    <section className="cms-card p-5 space-y-4" aria-labelledby="change-plan">
      <div>
        <h2 id="change-plan" className="font-display text-lg text-[var(--text-primary)] m-0">Change plan</h2>
        <p className="font-body text-xs text-[var(--text-muted)] m-0 mt-1">Upgrades are paid now and take effect once the payment is confirmed. Downgrades start when your current period ends.</p>
      </div>
      {pendingPlan && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--lito-border)] px-3 py-2 font-body text-sm">
          <span>Scheduled: switch to <strong className="capitalize">{pendingPlan}</strong> at period end.</span>
          <button type="button" className="underline font-semibold" disabled={change.isPending} onClick={() => change.mutate(null)}>Cancel</button>
        </div>
      )}
      {plansQ.isLoading ? <p className="font-body text-sm text-[var(--text-muted)]">Loading plans…</p> : (
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
          {plans.map((p) => {
            const isCurrent = p.key === currentPlan
            const contact = p.action === 'contact_sales'
            const label = isCurrent ? (lapsed ? 'Renew' : 'Current plan') : contact ? 'Contact sales' : 'Switch to this plan'
            return (
              <div key={p.key} className={['rounded-xl border p-4 flex flex-col gap-2', isCurrent ? 'border-[var(--lito-teal)]' : 'border-[var(--lito-border)]'].join(' ')}>
                <div className="font-body text-sm font-semibold">{p.name}</div>
                <div className="font-body text-sm">{p.is_free ? 'Free' : `${idr(p.price_monthly)} / month`}</div>
                {!!p.included_addons?.length && <div className="font-body text-xs text-[var(--text-muted)]">Add-ons: {p.included_addons.map((a) => a.name).join(', ')}</div>}
                <Button skin="cms" className="mt-auto w-full" disabled={contact || change.isPending || (isCurrent && !lapsed)}
                  onClick={() => (isCurrent ? navigate(`/onboarding/payment?plan=${encodeURIComponent(p.key)}`) : change.mutate(p.key))}>
                  {label}
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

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
      <td className="py-3 pr-4 font-body text-sm font-semibold whitespace-nowrap">{idr(p.amount_total)}</td>
      <td className="py-3 pr-4 whitespace-nowrap">
        <span className={`inline-block px-2 py-[2px] rounded-full text-xs font-semibold ${st.cls}`}>{st.label}</span>
        {p.status === 'rejected' && p.reject_reason && <div className="font-body text-xs text-[var(--text-muted)] mt-1 max-w-[220px] whitespace-normal">{p.reject_reason}</div>}
      </td>
      <td className="py-3 font-body text-sm whitespace-nowrap">
        {p.status === 'paid' ? date(p.paid_at) : open ? <Link to="/onboarding/payment" className="underline font-semibold">Continue</Link> : '—'}
      </td>
    </tr>
  )
}

export default function BillingHistoryPage() {
  const [status, setStatus] = useState<PlanPaymentStatus | ''>('')
  const [page, setPage] = useState(0)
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
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--cms-main-bg)] px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl text-[var(--text-primary)] m-0">Billing &amp; payment history</h1>
            <p className="font-body text-sm text-[var(--text-muted)] m-0 mt-1">Payments for your plan and the add-ons it includes.</p>
          </div>
          {sub && (
            <div className="cms-card px-4 py-3 text-right">
              <div className="font-body text-xs text-[var(--text-muted)]">Current plan</div>
              <div className="font-body text-sm font-semibold capitalize">{sub.plan} · {sub.status}</div>
              {sub.plan_expires_at && <div className="font-body text-xs text-[var(--text-muted)]">Renews / ends {date(sub.plan_expires_at)}</div>}
            </div>
          )}
        </header>

        {sub && sub.open_payment && (
          <div role="status" className="cms-card px-4 py-3 flex items-center justify-between gap-3 font-body text-sm">
            <span>{sub.open_payment.status === 'pending' ? `Waiting for your ${sub.open_payment.plan_key} payment (${idr(sub.open_payment.amount_total)}).` : `Your ${sub.open_payment.plan_key} transfer is awaiting verification.`}</span>
            <Link to={`/onboarding/payment?plan=${encodeURIComponent(sub.open_payment.plan_key)}`} className="underline font-semibold">{sub.open_payment.status === 'pending' ? 'Pay now' : 'View'}</Link>
          </div>
        )}

        {isOwner && sub && <PlanSwitcher currentPlan={sub.plan} pendingPlan={sub.pending_plan} lapsed={sub.status !== 'active'} />}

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
              <table className="w-full text-left">
                <thead>
                  <tr className="font-body text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="pb-2 pr-4 font-semibold">Date</th><th className="pb-2 pr-4 font-semibold">Plan &amp; add-ons</th>
                    <th className="pb-2 pr-4 font-semibold">Method</th><th className="pb-2 pr-4 font-semibold">Amount</th>
                    <th className="pb-2 pr-4 font-semibold">Status</th><th className="pb-2 font-semibold">Paid on</th>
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
      </div>
    </div>
  )
}
