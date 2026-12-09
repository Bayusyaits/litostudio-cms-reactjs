/**
 * PlanStep — first onboarding step: choose a plan BEFORE the organization exists.
 *
 * Everything shown comes from GET /cms/billing/plans (plans + plan_addons + addons),
 * i.e. exactly what the backend enforces — no hardcoded feature lists.
 * Rule: entitlements follow payment. Free starts immediately; a paid plan is recorded
 * and (when billing is live) paid via checkout; until then the org runs on Free.
 */
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, ArrowRight, Loader2 } from 'lucide-react'
import { orgService, Button, getErrorMessage, type PlanOption } from '@litostudio/ui-cms'

const money = (p: PlanOption, n: number) => {
  try {
    return new Intl.NumberFormat(p.currency === 'IDR' ? 'id-ID' : 'en-US', {
      style: 'currency', currency: p.currency, maximumFractionDigits: p.currency === 'IDR' ? 0 : 2,
    }).format(n)
  } catch {
    return `${p.currency} ${n}`
  }
}

export function formatPrice(p: PlanOption): string {
  if (p.is_free) return 'Free'
  if (p.action === 'contact_sales') return 'Custom'
  return money(p, p.price_monthly)
}

export function formatYearly(p: PlanOption): string | null {
  if (p.is_free || p.action === 'contact_sales' || !p.price_yearly) return null
  return `${money(p, p.price_yearly)}/yr`
}

const size = (mb: number) => (mb >= 1000 ? `${mb / 1000} GB` : `${mb} MB`)
const qty = (v: number, noun: string) => (v === -1 ? `Unlimited ${noun}` : `${v.toLocaleString('id-ID')} ${noun}`)

/** Feature lines in a fixed order, derived only from plan.limits (what the backend enforces). Missing key = skipped. */
export function planFeatureLines(limits: Record<string, number>): string[] {
  const l = limits
  const out: string[] = []
  if (l.sites !== undefined) out.push(qty(l.sites, l.sites === 1 ? 'website' : 'websites'))
  if (l.members !== undefined) out.push(qty(l.members, l.members === 1 ? 'team member' : 'team members'))
  if (l.storage_mb !== undefined) out.push(l.storage_mb === -1 ? 'Unlimited storage' : `${size(l.storage_mb)} storage`)
  if (l.products !== undefined) out.push(l.products === 0 ? 'No products' : l.products === -1 ? 'Unlimited products' : `Up to ${l.products.toLocaleString('id-ID')} products`)
  if (l.blog_posts !== undefined) out.push(l.blog_posts === -1 ? 'Unlimited blog posts' : `${l.blog_posts} blog posts`)
  if (l.stories !== undefined) out.push(l.stories === -1 ? 'Unlimited stories' : `${l.stories} stories`)
  if (l.portfolio_items !== undefined) out.push(l.portfolio_items === -1 ? 'Unlimited portfolio items' : `${l.portfolio_items} portfolio items`)
  if (l.image_max_mb !== undefined) out.push(`Images up to ${l.image_max_mb} MB`)
  if (l.video_max_mb !== undefined) out.push(`Videos up to ${size(l.video_max_mb)}`)
  out.push(l.custom_domain ? 'Custom domain' : 'Subdomain only')
  if (l.api_access) out.push(l.api_access >= 2 ? 'Full API access' : 'Read-only API access')
  return out
}

const CTA: Record<PlanOption['action'], string> = {
  select: 'Active immediately — no payment needed',
  pay: 'Pay by virtual account or bank transfer at the last step',
  contact_sales: 'Contact sales',
}

export function PlanStep({
  selected, onSelect, onContinue,
}: {
  selected: PlanOption | null
  onSelect: (plan: PlanOption) => void
  onContinue: () => void
}) {
  const { data: plans, isLoading, error, refetch } = useQuery({
    queryKey: ['billing', 'plans'],
    queryFn: orgService.getPlans,
    staleTime: 5 * 60 * 1000,
  })

  // Preselect Free once loaded so "Continue" is always actionable.
  const free = plans?.find((p) => p.is_free)
  useEffect(() => {
    if (!selected && free) onSelect(free)
  }, [selected, free, onSelect])

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Choose your plan</h2>
        <p className="font-body text-sm text-[var(--text-muted)]">
          Start free and upgrade whenever you need more. Features unlock as soon as a paid plan is active.
        </p>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-10 text-[var(--text-muted)]" role="status">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading plans…
        </div>
      )}

      {error && (
        <div className="px-3 py-3 rounded-lg bg-red-50 border border-red-200 space-y-2" role="alert">
          <p className="text-xs text-red-600 font-body">{getErrorMessage(error)}</p>
          <Button skin="cms" variant="secondary" onClick={() => refetch()}>Try again</Button>
        </div>
      )}

      <div className="grid gap-3" role="radiogroup" aria-label="Plans">
        {(plans ?? []).map((p) => {
          const active = selected?.key === p.key
          const lines = planFeatureLines(p.limits)
          const yearly = formatYearly(p)
          return (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelect(p)}
              className={[
                'text-left p-4 rounded-xl border-2 transition-all',
                active
                  ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10'
                  : 'border-[var(--lito-border)] hover:border-[var(--lito-teal)]/40',
              ].join(' ')}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-body text-sm font-semibold text-[var(--text-primary)]">{p.name}</div>
                  {p.description && <div className="font-body text-xs text-[var(--text-muted)] mt-0.5">{p.description}</div>}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-display text-lg font-semibold text-[var(--text-primary)]">{formatPrice(p)}</div>
                  {!p.is_free && p.action !== 'contact_sales' && (
                    <div className="font-body text-[11px] text-[var(--text-muted)]">per month{yearly ? ` · ${yearly}` : ''}</div>
                  )}
                </div>
              </div>

              <ul className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1">
                {lines.map((t) => (
                  <li key={t} className="flex items-center gap-1.5 font-body text-xs text-[var(--text-secondary)]">
                    <Check className="w-3 h-3 text-[var(--lito-teal)] shrink-0" /> {t}
                  </li>
                ))}
                <li className="flex items-center gap-1.5 font-body text-xs text-[var(--text-secondary)]">
                  <Check className="w-3 h-3 text-[var(--lito-teal)] shrink-0" /> {p.base_addon_count} core &amp; built-in add-ons
                </li>
                {p.included_addons.map((a) => (
                  <li key={a.slug} className="flex items-center gap-1.5 font-body text-xs text-[var(--text-secondary)]">
                    <Check className="w-3 h-3 text-[var(--lito-teal)] shrink-0" /> {a.name}
                  </li>
                ))}
              </ul>

              {active && (
                <div className="mt-3 font-body text-[11px] font-semibold text-[var(--lito-teal)]">{CTA[p.action]}</div>
              )}
            </button>
          )
        })}
      </div>

      {selected && !selected.is_free && (
        <p className="font-body text-xs text-[var(--text-muted)]" role="note">
          {selected.action === 'contact_sales'
            ? 'Custom plans are set up with our team. Your workspace starts on Free and we will reach out.'
            : 'Set up your workspace first. Payment (virtual account or bank transfer) is the last step; your plan activates once it is confirmed. Until then you stay on Free.'}
        </p>
      )}

      <Button skin="cms" className="w-full" rightIcon={<ArrowRight className="w-4 h-4" />} disabled={!selected || isLoading} onClick={onContinue}>
        Continue
      </Button>
    </div>
  )
}
