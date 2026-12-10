/**
 * Billing: what the current plan has used, and what every plan includes or locks.
 * Sources: GET /api/v1/cms/billing/usage and /billing/plans (both built from the enforced plan rules).
 */
import { Fragment } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Check, Lock } from 'lucide-react'
import { Button, getErrorMessage, orgService, planPaymentService, useToast } from '@litostudio/ui-cms'
import type { PlanOption, PlanUsage } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'

/** Customer service link (mailto: or WhatsApp URL), set per deployment. */
const SUPPORT_URL = import.meta.env.VITE_SUPPORT_URL as string | undefined

function usePlanChange() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const change = useMutation({
    mutationFn: (key: string | null) => planPaymentService.changePlan(key),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['subscription'] })
      if (r.action === 'pay') navigate(`/onboarding/payment?plan=${encodeURIComponent(r.plan_key ?? '')}`)
      else if (r.action === 'scheduled') toast.show({ message: `Switch to ${r.plan_key} scheduled for the end of your current period`, description: 'Updating features can take some time. Contact customer service if they have not changed after 2 days.', variant: 'success' })
      else toast.show({ message: 'Scheduled plan change cancelled', variant: 'info' })
    },
    onError: (e) => toast.show({ message: 'Could not change plan', description: getErrorMessage(e), variant: 'error' }),
  })
  const renew = (key: string) => navigate(`/onboarding/payment?plan=${encodeURIComponent(key)}`)
  return { change, renew }
}

export function PendingPlanNotice({ plan, endsAt, canCancel }: { plan: string; endsAt: string; canCancel: boolean }) {
  const { change } = usePlanChange()
  return (
    <div role="status" className="cms-card px-4 py-3 space-y-1 font-body text-sm">
      <div className="flex items-center justify-between gap-3">
        <span>Scheduled: switch to <strong className="capitalize">{plan}</strong> when your current period ends ({endsAt}).</span>
        {canCancel && <button type="button" className="underline font-semibold" disabled={change.isPending} onClick={() => change.mutate(null)}>Cancel</button>}
      </div>
      <p className="m-0 text-xs text-[var(--text-muted)]">
        Updating features can take some time after that date. If they have not changed after 2 days,{' '}
        {SUPPORT_URL ? <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="underline font-semibold">contact customer service</a> : 'contact customer service'}.
      </p>
    </div>
  )
}

/** Sends the request to Lito Studio's super admin (Support); stays "Requested" until they resolve it. */
function ContactSales({ planName }: { planName: string }) {
  const qc = useQueryClient()
  const toast = useToast()
  const status = useQuery({ queryKey: ['billing', 'contact-sales'], queryFn: orgService.getSalesRequest })
  const send = useMutation({
    mutationFn: orgService.requestSales,
    onSuccess: () => {
      qc.setQueryData(['billing', 'contact-sales'], { requested: true })
      toast.show({ message: 'Request sent. Our team will contact you.', variant: 'success' })
    },
    onError: (e) => toast.show({ message: 'Could not send the request', description: getErrorMessage(e), variant: 'error' }),
  })
  const requested = status.data?.requested ?? false
  return (
    <Button skin="cms" className="w-full mt-2" aria-label={`${requested ? 'Requested' : 'Contact sales'}: ${planName}`}
      disabled={requested || send.isPending || status.isLoading} onClick={() => send.mutate()}>
      {requested ? 'Requested' : 'Contact sales'}
    </Button>
  )
}

function PlanAction({ plan, isCurrent, lapsed }: { plan: PlanOption; isCurrent: boolean; lapsed: boolean }) {
  const { change, renew } = usePlanChange()
  const contact = plan.action === 'contact_sales'
  if (contact && !isCurrent) return <ContactSales planName={plan.name} />
  const label = isCurrent ? (lapsed ? 'Renew' : 'Current') : 'Switch'
  return (
    <Button skin="cms" className="w-full mt-2" aria-label={`${label}: ${plan.name}`}
      disabled={change.isPending || (isCurrent && !lapsed)}
      onClick={() => (isCurrent ? renew(plan.key) : change.mutate(plan.key))}>
      {label}
    </Button>
  )
}

const size = (mb: number) => (mb >= 1000 ? `${Number((mb / 1000).toFixed(1))} GB` : `${mb} MB`)

function UsageRow({ item }: { item: PlanUsage['usage'][number] }) {
  const { label, used, max, unit, locked_from: lockedFrom } = item
  const show = (n: number) => (unit === 'mb' ? size(n) : String(n))
  const percent = max ? Math.min(100, (used / max) * 100) : 0
  return (
    <li className={['rounded-lg border border-[var(--lito-border)] p-3', lockedFrom ? 'bg-[var(--cms-main-bg)]' : ''].join(' ')}>
      <div className="flex items-center justify-between gap-2 font-body text-xs text-[var(--text-muted)]">
        <span>{label}</span>
        {lockedFrom && <Lock size={12} aria-hidden="true" />}
      </div>
      {lockedFrom ? (
        <div className="font-body text-sm mt-1 text-[var(--text-muted)]">Locked · from {lockedFrom}</div>
      ) : (
        <>
          <div className="font-body text-sm font-semibold mt-1">{show(used)} <span className="font-normal text-[var(--text-muted)]">of {max === null ? 'unlimited' : show(max)}</span></div>
          {max !== null && (
            <>
              <div className="mt-2 h-1.5 rounded-full bg-[var(--lito-border)] overflow-hidden" aria-hidden="true">
                <div className={['h-full rounded-full', percent >= 100 ? 'bg-[var(--sev-crit-fg)]' : 'bg-[var(--lito-teal)]'].join(' ')} style={{ width: `${percent}%` }} />
              </div>
              <div className="font-body text-xs text-[var(--text-muted)] mt-1">{used >= max ? 'Limit reached' : `You can add ${show(max - used)} more`}</div>
            </>
          )}
        </>
      )}
    </li>
  )
}

export function UsagePanel() {
  const q = useQuery({ queryKey: ['billing', 'usage'], queryFn: orgService.getPlanUsage })
  if (!q.data) return null
  return (
    <section className="cms-card p-5 space-y-4" aria-labelledby="plan-usage">
      <h2 id="plan-usage" className="font-display text-lg text-[var(--text-primary)] m-0">What you can add</h2>
      <ul className="m-0 p-0 list-none grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
        {q.data.usage.map((item) => <UsageRow key={item.label} item={item} />)}
      </ul>
    </section>
  )
}

function Value({ value }: { value: boolean | string | undefined }) {
  if (value === true) return <><Check size={15} className="inline text-[var(--lito-teal)]" aria-hidden="true" /><span className="sr-only">Included</span></>
  if (value === false || value === undefined) return <><Lock size={13} className="inline text-[var(--text-muted)] opacity-50" aria-hidden="true" /><span className="sr-only">Locked</span></>
  return <>{value}</>
}

/** The plan the table recommends. */
const BEST_DEAL = 'business'

/** `onSelect` turns the table into a plan picker (onboarding): `currentPlan` is then the picked plan. */
export function PlanComparison({ currentPlan, lapsed = false, canSwitch = false, onSelect }: {
  currentPlan: string; lapsed?: boolean; canSwitch?: boolean; onSelect?: (plan: PlanOption) => void
}) {
  const q = useQuery({ queryKey: ['billing', 'plans'], queryFn: orgService.getPlans, staleTime: 5 * 60_000 })
  const plans = ((q.data ?? []) as PlanOption[]).filter((p) => p.features)
  const groups = plans[0]?.features
  if (!groups) return null
  const border = (key: string) => (key === BEST_DEAL ? 'border-x-2 border-x-[var(--lito-gold)]' : '')
  // Class names are written out in full: Tailwind only builds the ones it can read here.
  const column = (key: string) => [
    key === currentPlan ? 'bg-[color-mix(in_srgb,var(--lito-teal)_14%,var(--cms-card-bg))]'
      : key === BEST_DEAL ? 'bg-[color-mix(in_srgb,var(--lito-gold)_14%,var(--cms-card-bg))]' : '',
    border(key),
  ].join(' ')
  return (
    <section className="cms-card p-5 space-y-4" aria-labelledby="compare-plans">
      <div>
        <h2 id="compare-plans" className="font-display text-lg text-[var(--text-primary)] m-0">Compare all features</h2>
        <p className="font-body text-xs text-[var(--text-muted)] m-0 mt-1">
          <Check size={12} className="inline text-[var(--lito-teal)]" aria-hidden="true" /> included · <Lock size={11} className="inline" aria-hidden="true" /> locked. Locked content is hidden, not deleted.
          {!onSelect && ' Upgrades are paid now; downgrades start when your current period ends.'}
          {' '}"On request" add-ons are switched on by Lito Studio:{' '}
          {SUPPORT_URL ? <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className="underline font-semibold">contact customer service</a> : 'contact customer service'}.
        </p>
      </div>
      {/* Sideways scrolling would stop the name row sticking to the page, so it is only used on narrow screens. */}
      <div className="overflow-x-auto xl:overflow-visible">
        <table className="w-full min-w-[900px] table-fixed font-body text-xs border-collapse">
          {/* Business Elite and Enterprise get the wider columns. */}
          <colgroup>
            <col style={{ width: '20%' }} />
            {plans.map((p) => <col key={p.key} style={{ width: ['business-elite', 'enterprise'].includes(p.key) ? '16%' : `${48 / Math.max(plans.length - 2, 1)}%` }} />)}
          </colgroup>
          <thead>
            {/* Only this row stays on screen while scrolling the features. */}
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-20 bg-[var(--cms-card-bg)] text-left py-2 pr-3 shadow-[0_1px_0_var(--lito-border)]">Feature</th>
              {plans.map((p) => (
                <th key={p.key} scope="col" className={`sticky top-0 z-10 py-2 px-2 text-center align-bottom text-sm font-semibold bg-[var(--cms-card-bg)] shadow-[0_1px_0_var(--lito-border)] ${border(p.key)}`}>
                  {p.key === BEST_DEAL && (
                    <span className="mb-1 inline-block rounded-full bg-[var(--lito-gold)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#111]">Best deal</span>
                  )}
                  <div>{p.name}</div>
                </th>
              ))}
            </tr>
            <tr>
              <td className="sticky left-0 bg-[var(--cms-card-bg)]" />
              {plans.map((p) => (
                <td key={p.key} className={`py-2 px-2 text-center align-bottom ${column(p.key)}`}>
                  <div>{p.action === 'contact_sales' ? 'Contact sales' : p.is_free ? 'Free' : `${formatIdr(p.price_monthly)} / month`}</div>
                  <div className="text-[var(--text-muted)]">{p.key === currentPlan ? (onSelect ? 'Selected' : 'Your plan') : !p.is_free && p.action !== 'contact_sales' ? '+ tax' : '\u00a0'}</div>
                  {canSwitch && <PlanAction plan={p} isCurrent={p.key === currentPlan} lapsed={lapsed} />}
                  {onSelect && (
                    <Button skin="cms" variant={p.key === currentPlan ? 'primary' : 'secondary'} className="w-full mt-2"
                      aria-pressed={p.key === currentPlan} aria-label={`Select: ${p.name}`} onClick={() => onSelect(p)}>
                      {p.key === currentPlan ? 'Selected' : 'Select'}
                    </Button>
                  )}
                </td>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((g, gi) => (
              <Fragment key={g.group}>
                <tr>
                  <th scope="colgroup" colSpan={plans.length + 1} className="text-left pt-5 pb-1 text-[11px] uppercase tracking-wide text-[var(--text-muted)]">{g.group}</th>
                </tr>
                {g.items.map((item, i) => (
                  <tr key={item.label} className="border-t border-[var(--lito-border)]">
                    <th scope="row" className="sticky left-0 bg-[var(--cms-card-bg,#fff)] text-left font-normal py-2 pr-3">{item.label}</th>
                    {plans.map((p) => (
                      <td key={p.key} className={`py-2 px-2 text-center ${column(p.key)}`}><Value value={p.features![gi]!.items[i]!.value} /></td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
