// Tax and receipt settings of one website's till. Only the owner can change them.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Switch, getErrorMessage, posService, useToast } from '@litostudio/ui-cms'
import type { PosBusinessType, PosSettings } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { BUSINESS_LABELS } from './labels'
import { usePos } from './usePos'

/** Cheaper unit prices from a quantity up. Only whole rows are saved. */
function Wholesale({ siteId, tiers, onChange }: { siteId: string; tiers: PosSettings['tiers']; onChange: (tiers: PosSettings['tiers']) => void }) {
  const catalog = useQuery({ queryKey: ['pos', 'catalog', siteId], queryFn: () => posService.catalog(siteId) })
  const products = catalog.data?.products ?? []
  const [draft, setDraft] = useState({ product_id: '', min_qty: '', price: '' })
  const min = Math.round(Number(draft.min_qty))
  const price = Math.round(Number(draft.price))
  const valid = !!draft.product_id && min >= 2 && draft.price !== '' && price >= 0

  return (
    <fieldset className="border-0 p-0 m-0 space-y-2 font-body text-sm text-[var(--text-primary)]">
      <legend className="mb-1">Wholesale prices. The price applies by itself once the quantity is reached; such items take no other offer.</legend>
      {tiers.map((t, i) => {
        const name = products.find((p) => p.id === t.product_id)?.name ?? 'Removed product'
        return (
          <div key={`${t.product_id}:${t.min_qty}`} className="flex items-center gap-2">
            <span className="flex-1">{name} · from {t.min_qty} · {formatIdr(t.price)} each</span>
            <Button skin="cms" type="button" variant="ghost" size="sm" aria-label={`Remove wholesale price of ${name}`} onClick={() => onChange(tiers.filter((_, n) => n !== i))}>Remove</Button>
          </div>
        )
      })}
      <div className="flex flex-wrap gap-2">
        <select className="cms-input" style={{ width: 'auto', maxWidth: 220 }} aria-label="Wholesale product" value={draft.product_id} onChange={(e) => setDraft({ ...draft, product_id: e.target.value })}>
          <option value="">Choose a product</option>
          {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input className="cms-input" style={{ width: 90 }} type="number" min={2} placeholder="From qty" aria-label="From quantity" value={draft.min_qty} onChange={(e) => setDraft({ ...draft, min_qty: e.target.value })} />
        <input className="cms-input" style={{ width: 130 }} type="number" min={0} placeholder="Unit price" aria-label="Wholesale unit price" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
        <Button skin="cms" type="button" variant="secondary" size="sm" disabled={!valid} onClick={() => {
          onChange([...tiers.filter((t) => !(t.product_id === draft.product_id && t.min_qty === min)), { product_id: draft.product_id, min_qty: min, price }])
          setDraft({ product_id: '', min_qty: '', price: '' })
        }}>Add price</Button>
      </div>
    </fieldset>
  )
}

function Form({ siteId, initial, canEdit }: { siteId: string; initial: PosSettings; canEdit: boolean }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [form, setForm] = useState(initial)
  const set = (patch: Partial<PosSettings>) => setForm((f) => ({ ...f, ...patch }))
  const save = useMutation({
    mutationFn: () => posService.saveSettings(siteId, form),
    onSuccess: () => { toast.show({ message: 'Saved', variant: 'success' }); void qc.invalidateQueries({ queryKey: ['pos'] }) },
    onError: (e) => toast.show({ message: 'Not saved', description: getErrorMessage(e), variant: 'error' }),
  })
  const label = 'block space-y-1 font-body text-sm text-[var(--text-primary)]'

  return (
    <form className="cms-card p-4 space-y-4 max-w-lg" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <fieldset disabled={!canEdit} className="border-0 p-0 m-0 space-y-4">
        <label className={label}>
          <span>Business type of this website. It decides the order types; dine-in is for Food &amp; Beverage.</span>
          <select className="cms-input" value={form.business_type ?? ''} onChange={(e) => set({ business_type: (e.target.value || null) as PosBusinessType | null })}>
            <option value="">Same as the organization</option>
            {Object.entries(BUSINESS_LABELS).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <label className={label}>
          <span>Tax rate (%). 0 means no tax.</span>
          <input className="cms-input" type="number" min={0} max={100} step="0.01" required value={form.tax_rate} onChange={(e) => set({ tax_rate: Number(e.target.value) })} />
        </label>
        <Switch label="Prices already include tax" checked={form.tax_inclusive} disabled={!canEdit} onChange={(tax_inclusive) => set({ tax_inclusive })} />
        <label className={label}>
          <span>Service charge (%). 0 means none.</span>
          <input className="cms-input" type="number" min={0} max={100} step="0.01" required value={form.service_rate} onChange={(e) => set({ service_rate: Number(e.target.value) })} />
        </label>
        <Switch label="Service charge for dine-in only" checked={form.service_dine_in_only} disabled={!canEdit} onChange={(service_dine_in_only) => set({ service_dine_in_only })} />
        <label className={label}>
          <span>Number of tables (for dine-in). 0 means no floor plan.</span>
          <input className="cms-input" type="number" min={0} max={100} step={1} required value={form.table_count} onChange={(e) => set({ table_count: Math.round(Number(e.target.value)) })} />
        </label>
        <label className={label}>
          <span>Who can change an item’s price at the till</span>
          <select className="cms-input" value={form.price_override} onChange={(e) => set({ price_override: e.target.value as PosSettings['price_override'] })}>
            <option value="staff">Every cashier</option>
            <option value="manager">Admin and owner only</option>
          </select>
        </label>
        <Wholesale siteId={siteId} tiers={form.tiers} onChange={(tiers) => set({ tiers })} />
        <label className={label}>
          <span>Text above the receipt (address, phone, tax number)</span>
          <textarea className="cms-input" rows={3} maxLength={500} value={form.receipt_header} onChange={(e) => set({ receipt_header: e.target.value })} />
        </label>
        <label className={label}>
          <span>Text below the receipt</span>
          <textarea className="cms-input" rows={2} maxLength={500} value={form.receipt_footer} onChange={(e) => set({ receipt_footer: e.target.value })} />
        </label>
        <label className={label}>
          <span>Receipt paper</span>
          <select className="cms-input" value={form.paper_width} onChange={(e) => set({ paper_width: Number(e.target.value) as 58 | 80 })}>
            <option value={58}>58 mm</option><option value={80}>80 mm</option>
          </select>
        </label>
      </fieldset>
      {canEdit
        ? <Button skin="cms" type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        : <p className="m-0 font-body text-xs text-[var(--text-muted)]">Only the owner can change these.</p>}
    </form>
  )
}

export default function SettingsView() {
  const { siteId, isOwner } = usePos()
  const settings = useQuery({ queryKey: ['pos', 'settings', siteId], queryFn: () => posService.settings(siteId) })
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
      <h1 className="font-display text-2xl text-[var(--text-primary)] m-0">POS settings</h1>
      {settings.isLoading && <p className="font-body text-sm">Loading…</p>}
      {settings.isError && <p className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(settings.error)}</p>}
      {settings.data && <Form siteId={siteId} initial={settings.data} canEdit={isOwner} />}
    </div>
  )
}
