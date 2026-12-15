/**
 * AddonStore — the "Add-ons" tab of /settings/billing. Pick add-ons → an invoice is issued → pay it (virtual account
 * or bank transfer). An add-on only switches on after the payment is verified. Prices come from the server; outside
 * Indonesia they are shown in dollars but charged in rupiah.
 */
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth.store'
import { addonService } from '@/services/addon.service'
import { Select, getErrorMessage, addonBillingService, entitlementLabel, planPaymentService, priceLabel } from '@litostudio/ui-cms'
import type { BillInvoice, CatalogItem } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'

type Period = 'monthly' | 'yearly'
const featureName = (key: string, catalog: CatalogItem[]) => catalog.find((c) => c.key === key)?.name ?? key.replace(/_/g, ' ')

export default function AddonStore({ canManage }: { canManage: boolean }) {
  const orgId = useAuthStore((s) => s.user?.org_id) ?? ''
  const qc = useQueryClient()
  const [picked, setPicked] = useState<Record<string, Period>>({})
  const [error, setError] = useState<string | null>(null)
  const clientKey = useRef<string>(crypto.randomUUID())

  const catalog = useQuery({ queryKey: ['addon-billing', 'catalog'], queryFn: addonBillingService.catalog, staleTime: 60_000 })
  const held = useQuery({ queryKey: ['addon-billing', 'entitlements'], queryFn: addonBillingService.entitlements })
  const invoices = useQuery({ queryKey: ['addon-billing', 'invoices'], queryFn: () => addonBillingService.invoices('open'), enabled: canManage })
  const config = useQuery({ queryKey: ['plan-payment', 'config'], queryFn: planPaymentService.getConfig, staleTime: 5 * 60_000, enabled: canManage })
  // What actually works on the selected workspace (plan, purchase or switched on), same list as the Add-ons page.
  const installed = useQuery({ queryKey: ['addons:org', orgId], queryFn: () => addonService.listOrgAddons(orgId), enabled: !!orgId })

  const items = catalog.data?.items ?? []
  const currency = catalog.data?.currency ?? 'IDR'
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['addon-billing'] }) }

  const buy = useMutation({
    mutationFn: () => addonBillingService.purchase(Object.entries(picked).map(([key, period]) => ({ key, period })), clientKey.current),
    onSuccess: () => { setPicked({}); setError(null); clientKey.current = crypto.randomUUID(); refresh() },
    onError: (e) => setError(getErrorMessage(e)),
  })
  const pay = useMutation({
    mutationFn: ({ id, method }: { id: string; method: 'va' | 'bank_transfer' }) => addonBillingService.pay(id, method),
    onSuccess: (res) => {
      setError(null); refresh()
      if (res.payment_url) window.location.assign(res.payment_url)
    },
    onError: (e) => setError(getErrorMessage(e)),
  })
  const stop = useMutation({
    mutationFn: ({ id, cancel }: { id: string; cancel: boolean }) => addonBillingService.setCancelAtPeriodEnd(id, cancel),
    onSuccess: refresh,
    onError: (e) => setError(getErrorMessage(e)),
  })

  const flip = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => addonService.update(orgId, id, { enabled }),
    onSuccess: () => { setError(null); void qc.invalidateQueries({ queryKey: ['addons:org', orgId] }) },
    onError: (e) => setError(getErrorMessage(e)),
  })

  const toggle = (key: string) => setPicked((p) => { const n = { ...p }; if (n[key]) delete n[key]; else n[key] = 'monthly'; return n })
  const pickedKeys = Object.keys(picked)
  const openInvoices = (invoices.data ?? []).filter((i: BillInvoice) => i.status === 'open')
  const methods = config.data?.methods
  const bank = config.data?.bank_account
  const active = new Map((installed.data ?? []).filter((a) => a.enabled && a.addons).map((a) => [a.addons!.slug, a.addons!.name]))
  // Bought ones first (with their status, also when ended), then every other add-on of the workspace with its switch.
  const bought = new Set((held.data ?? []).map((e) => e.feature_key))
  const others = [...new Map((installed.data ?? []).filter((a) => a.addons && !bought.has(a.addons.slug))
    .sort((a, b) => Number(!!b.site_id) - Number(!!a.site_id)).map((a) => [a.addons!.slug, a])).values()]
    .sort((a, b) => a.addons!.name.localeCompare(b.addons!.name))

  return (
    <div className="space-y-6">
      {error && <div role="alert" className="cms-card px-4 py-3 font-body text-sm text-[var(--sev-crit-fg)]">{error}</div>}

      {openInvoices.length > 0 && (
        <section className="cms-card p-5 space-y-3" aria-label="Invoices to pay">
          <h2 className="font-display text-lg m-0">Invoices to pay</h2>
          {openInvoices.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--lito-border)] pt-3 first:border-t-0 first:pt-0">
              <div>
                <div className="font-mono text-xs text-[var(--text-muted)]">{inv.number}</div>
                <div className="font-body text-sm font-semibold">{formatIdr(inv.total)}{inv.tax > 0 && <span className="font-normal text-[var(--text-muted)]"> · incl. tax {formatIdr(inv.tax)}</span>}</div>
              </div>
              <div className="flex gap-2">
                {methods?.va && <button type="button" className="cms-btn cms-btn-primary cms-btn-sm" disabled={pay.isPending} onClick={() => pay.mutate({ id: inv.id, method: 'va' })}>Pay by virtual account</button>}
                {methods?.bank_transfer && <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" disabled={pay.isPending} onClick={() => pay.mutate({ id: inv.id, method: 'bank_transfer' })}>Pay by bank transfer</button>}
              </div>
              {pay.data && pay.variables?.id === inv.id && pay.variables.method === 'bank_transfer' && bank && (
                <p className="basis-full font-body text-sm m-0">
                  Transfer exactly <strong>{formatIdr(inv.total)}</strong> to {bank.bank_name} {bank.account_number} ({bank.account_name}). We confirm it within one working day, then your add-on turns on.
                </p>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="cms-card p-5 space-y-3" aria-label="Add-ons for sale">
        <h2 className="font-display text-lg m-0">Add-ons</h2>
        {catalog.isLoading ? <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>
          : catalog.isError ? <p className="font-body text-sm text-[var(--sev-crit-fg)]">Could not load add-ons. Please try again.</p>
          : items.length === 0 ? <p className="font-body text-sm text-[var(--text-muted)]">No add-ons are for sale yet.</p>
          : (
            <ul className="m-0 p-0 list-none divide-y divide-[var(--lito-border)]">
              {items.map((it) => {
                const on = !!picked[it.key]
                return (
                  <li key={it.key} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      {canManage && <input type="checkbox" checked={on} onChange={() => toggle(it.key)} aria-label={`Add ${it.name}`} />}
                      <span>
                        <span className="block font-body text-sm font-semibold">{it.name}{active.has(it.key) && <span className="ml-2 font-normal text-xs text-[var(--text-muted)]">Active</span>}</span>
                        <span className="block font-body text-xs text-[var(--text-muted)]">
                          {priceLabel(it, picked[it.key] ?? 'monthly', currency)}
                          {it.setup_fee > 0 && ` + one-time setup ${formatIdr(it.setup_fee)}`}
                        </span>
                      </span>
                    </label>
                    {on && it.billing_model === 'recurring' && it.yearly !== null && (
                      <Select aria-label={`Billing period for ${it.name}`} value={picked[it.key]!} onChange={(v) => setPicked((p) => ({ ...p, [it.key]: v as Period }))}
                        options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        {currency === 'USD' && <p className="font-body text-xs text-[var(--text-muted)] m-0">Shown in US dollars for reference. You are charged in Indonesian rupiah.</p>}
        {canManage ? (
          <div className="flex justify-end">
            <button type="button" className="cms-btn cms-btn-primary" disabled={pickedKeys.length === 0 || buy.isPending} onClick={() => buy.mutate()}>
              {buy.isPending ? 'Creating invoice…' : pickedKeys.length ? `Continue with ${pickedKeys.length} add-on${pickedKeys.length > 1 ? 's' : ''}` : 'Choose add-ons'}
            </button>
          </div>
        ) : <p className="font-body text-xs text-[var(--text-muted)] m-0">Only owners and admins can buy or change add-ons.</p>}
      </section>

      <section className="cms-card p-5 space-y-3" aria-label="Your add-ons">
        <h2 className="font-display text-lg m-0">Your add-ons</h2>
        {held.isLoading || installed.isLoading ? <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>
          : held.isError || installed.isError ? <p className="font-body text-sm text-[var(--sev-crit-fg)]">Could not load your add-ons.</p>
          : (held.data ?? []).length + others.length === 0 ? <p className="font-body text-sm text-[var(--text-muted)]">This workspace has no add-ons yet.</p> : (
          <ul className="m-0 p-0 list-none divide-y divide-[var(--lito-border)]">
            {(held.data ?? []).map((e) => (
              <li key={e.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-body text-sm font-semibold">{featureName(e.feature_key, items)}{e.quantity > 1 ? ` × ${e.quantity}` : ''}</div>
                  <div className="font-body text-xs text-[var(--text-muted)]">{entitlementLabel(e)}</div>
                </div>
                {canManage && e.status === 'ACTIVE' && e.renewal_policy !== 'none' && (
                  <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" disabled={stop.isPending} onClick={() => stop.mutate({ id: e.id, cancel: !e.cancel_at_period_end })}>
                    {e.cancel_at_period_end ? 'Keep renewing' : 'Stop at period end'}
                  </button>
                )}
              </li>
            ))}
            {others.map((a) => {
              const { name, tier } = a.addons!
              // Only built-in add-ons have a switch: core ones are required, plan ones follow the plan.
              const note = tier === 'core' ? 'Always on · required by the website'
                : tier === 'marketplace' ? (a.enabled ? 'Always on · included in your plan' : 'Off · buy it above to turn it on')
                : a.enabled ? 'On' : 'Off'
              return (
                <li key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-body text-sm font-semibold">{name}</div>
                    <div className="font-body text-xs text-[var(--text-muted)]">{note}</div>
                  </div>
                  {canManage && tier === 'builtin' && (
                    <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" aria-label={`${a.enabled ? 'Turn off' : 'Turn on'} ${name}`}
                      disabled={flip.isPending} onClick={() => flip.mutate({ id: a.id, enabled: !a.enabled })}>
                      {a.enabled ? 'Turn off' : 'Turn on'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
