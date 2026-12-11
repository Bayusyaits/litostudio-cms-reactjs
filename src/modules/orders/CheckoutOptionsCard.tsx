// What website checkout and the till may use: courier brands, online payment channels and bank accounts.
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Input, getErrorMessage, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import { ordersService, type CheckoutOptions, type PaymentAccount } from '@/services/content.service'

type Draft = Pick<CheckoutOptions, 'couriers' | 'channels' | 'accounts'>
const NEW_ACCOUNT: PaymentAccount = { bank_name: '', account_number: '', account_name: '' }
const validAccount = (a: PaymentAccount) => a.bank_name.trim().length >= 2 && /^[0-9]{5,30}$/.test(a.account_number) && a.account_name.trim().length >= 2

export function CheckoutOptionsCard() {
  const { activeSite } = useWebsiteStore()
  const role = useAuthStore((s) => s.user?.org_role)
  const qc = useQueryClient()
  const toast = useToast()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const banks = useQuery({ queryKey: ['banks'], queryFn: () => ordersService.banks(), enabled: !!draft, staleTime: Infinity }).data
  const key = ['checkout-options', activeSite?.id]
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => ordersService.checkoutOptions(activeSite!.id),
    enabled: !!activeSite && (role === 'owner' || role === 'admin'),
  })
  if (!data || !activeSite) return null
  const owner = role === 'owner'

  async function save() {
    setSaving(true)
    try {
      const { accounts, ...rest } = draft!
      // Accounts decide where money goes, so only the owner sends them.
      await ordersService.saveCheckoutOptions({ site_id: activeSite!.id, ...rest, ...(owner ? { accounts } : {}) })
      setDraft(null)
      await qc.invalidateQueries({ queryKey: key })
      void qc.invalidateQueries({ queryKey: ['pos', 'checkout-options'] })
      toast.show({ message: 'Payment and shipping saved', variant: 'success' })
    } catch (err) {
      toast.show({ message: 'Could not save', description: getErrorMessage(err), variant: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const names = (codes: string[], catalog: { code: string; name: string }[]) =>
    catalog.filter((i) => codes.includes(i.code)).map((i) => i.name).join(', ')

  const checklist = (legend: string, field: 'couriers' | 'channels', catalog: { code: string; name: string }[], note: string) => (
    <fieldset className="m-0 border-0 p-0">
      <legend className="font-body text-sm font-semibold mb-1">{legend}</legend>
      <p className="font-body text-xs text-[var(--text-muted)] m-0 mb-2">{note}</p>
      <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
        {catalog.map((item) => (
          <label key={item.code} className="flex items-center gap-2 font-body text-sm cursor-pointer">
            <input type="checkbox" checked={draft![field].includes(item.code)}
              onChange={(e) => setDraft({ ...draft!, [field]: e.target.checked ? [...draft![field], item.code] : draft![field].filter((c) => c !== item.code) })} />
            {item.name}
          </label>
        ))}
      </div>
    </fieldset>
  )

  const setAccount = (index: number, patch: Partial<PaymentAccount>) =>
    setDraft({ ...draft!, accounts: draft!.accounts.map((a, i) => (i === index ? { ...a, ...patch } : a)) })
  const valid = !!draft && draft.couriers.length > 0 && (!owner || draft.accounts.every(validAccount))

  return (
    <div className="cms-card p-4 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-body text-sm font-semibold m-0">Payment and shipping</p>
          <p className="font-body text-xs text-[var(--text-muted)] m-0">Used by website checkout and the point of sale.</p>
        </div>
        {!draft && <button type="button" className="cms-btn" onClick={() => setDraft({ couriers: data.couriers, channels: data.channels, accounts: data.accounts })}>Change</button>}
      </div>

      {!draft ? (
        <dl className="m-0 font-body text-xs space-y-1">
          <div><dt className="inline font-semibold">Couriers: </dt><dd className="inline m-0">{data.courier_on_plan ? names(data.couriers, data.courier_catalog) : 'not on your plan'}</dd></div>
          <div><dt className="inline font-semibold">Online payment: </dt><dd className="inline m-0">{data.online_on_plan ? names(data.channels, data.channel_catalog) || 'all channels' : 'not on your plan'}</dd></div>
          <div><dt className="inline font-semibold">Bank accounts: </dt><dd className="inline m-0">{data.accounts.map((a) => `${a.bank_name} ${a.account_number} (${a.account_name})`).join(', ') || 'none'}</dd></div>
        </dl>
      ) : (
        <>
          {data.courier_on_plan && checklist('Courier brands', 'couriers', data.courier_catalog, 'Shoppers and cashiers can only choose these. Keep at least one.')}
          {data.online_on_plan && checklist('Online payment banks and channels', 'channels', data.channel_catalog, 'Offered on the payment page. Tick none to offer everything.')}
          <fieldset className="m-0 border-0 p-0 space-y-2">
            <legend className="font-body text-sm font-semibold mb-1">Bank accounts for transfers</legend>
            <p className="font-body text-xs text-[var(--text-muted)] m-0">
              Shown for bank transfers at the till, and on the website when online payment is not used.{!owner && ' Only the owner can change them.'}
            </p>
            <datalist id="id-banks">{banks?.map((b) => <option key={b.code} value={b.short_name || b.name}>{b.name}</option>)}</datalist>
            {draft.accounts.map((a, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
                <Input aria-label="Bank" placeholder="Bank (e.g. BCA)" list="id-banks" disabled={!owner} value={a.bank_name} onChange={(e) => setAccount(i, { bank_name: e.target.value })} />
                <Input aria-label="Account number" placeholder="Account number (digits only)" disabled={!owner} value={a.account_number} onChange={(e) => setAccount(i, { account_number: e.target.value })} />
                <Input aria-label="Account holder name" placeholder="Account holder name" disabled={!owner} value={a.account_name} onChange={(e) => setAccount(i, { account_name: e.target.value })} />
                {owner && <button type="button" className="cms-btn" onClick={() => setDraft({ ...draft, accounts: draft.accounts.filter((_, n) => n !== i) })}>Remove</button>}
              </div>
            ))}
            {owner && draft.accounts.length < 10 && (
              <button type="button" className="cms-btn" onClick={() => setDraft({ ...draft, accounts: [...draft.accounts, NEW_ACCOUNT] })}>Add account</button>
            )}
          </fieldset>
          <div className="flex gap-2">
            <Button skin="cms" type="button" loading={saving} disabled={!valid} onClick={() => void save()}>Save</Button>
            <button type="button" className="cms-btn" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </>
      )}
    </div>
  )
}
