// The order: customer, order type and table, items, promotions, totals and payment. Every total comes from the server quote.
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Banknote, CreditCard, Landmark, QrCode, X } from 'lucide-react'
import { Button, getErrorMessage, posService, Select } from '@litostudio/ui-cms'
import type { PosFulfillment, PosPaymentMethod, PosQuote } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { shippingOriginsService } from '@/services/shipping-origins.service'
import { FULFILLMENT_LABELS, PAYMENT_LABELS } from '../labels'
import { usePosCart } from '../posCart'
import { draftTables } from '../tables'
import { CartLines } from './CartLines'
import { CustomerPicker } from './CustomerPicker'
import { DeliveryForm } from './DeliveryForm'
import { PromoPicker } from './PromoPicker'

interface Props {
  siteId: string
  isManager: boolean
  quote: PosQuote | undefined
  /** The quote is for an older basket, or is being fetched. */
  pricing: boolean
  quoteError: unknown
  busy: boolean
  orderTypes: PosFulfillment[]
  /** The loyalty program is active. */
  loyalty: boolean
  method: PosPaymentMethod
  onMethod: (method: PosPaymentMethod) => void
  onCharge: () => void
  /** Keep this order as a draft and start another. */
  onNewOrder: () => void
  onDiscard: () => void
  onClose: () => void
}

const row = (label: string, value: string, strong = false) => (
  <div className={`flex justify-between gap-3 ${strong ? 'font-semibold text-lg pt-1' : ''}`}>
    <dt className={strong ? '' : 'text-[var(--text-muted)]'}>{label}</dt><dd className={`m-0 ${strong ? 'text-[var(--lito-teal)]' : ''}`}>{value}</dd>
  </div>
)

const METHOD_ICONS = { cash: Banknote, card: CreditCard, transfer: Landmark, qris: QrCode } as const

export function CartPanel({ siteId, isManager, quote, pricing, quoteError, busy, orderTypes, loyalty, method, onMethod, onCharge, onNewOrder, onDiscard, onClose }: Props) {
  const cart = usePosCart()
  const [custom, setCustom] = useState({ name: '', price: '' })
  const settings = useQuery({ queryKey: ['pos', 'settings', siteId], queryFn: () => posService.settings(siteId) })
  const orderType = cart.fulfillment && orderTypes.includes(cart.fulfillment) ? cart.fulfillment : orderTypes[0]!
  const tableCount = orderType === 'dine_in' ? settings.data?.table_count ?? 0 : 0
  const busyTables = useQuery({ queryKey: ['pos', 'tables', siteId], queryFn: () => posService.tables(siteId), enabled: tableCount > 0 })
  const holds = useQuery({ queryKey: ['pos', 'holds', siteId], queryFn: () => posService.holds(siteId), enabled: tableCount > 0 })
  const ordering = draftTables(holds.data ?? [], cart.bill?.id)

  // The shops of this website are its shipping origins. The default one is used until another is picked.
  const stores = useQuery({ queryKey: ['pos', 'stores', siteId], queryFn: () => shippingOriginsService.getList(siteId) })
  const shops = stores.data ?? []
  const storeId = cart.storeId && shops.some((s) => s.id === cart.storeId) ? cart.storeId : (shops.find((s) => s.is_default) ?? shops[0])?.id
  const nik = cart.customer.nik?.trim() ?? ''
  const nikInvalid = nik !== '' && !/^\d{16}$/.test(nik)

  const empty = cart.lines.length === 0
  const current = !empty && !pricing && !quoteError ? quote : undefined
  const needsTable = tableCount > 0 && !cart.table
  const blocked = !current || current.problems.length > 0 || current.promo_errors.length > 0 || needsTable || nikInvalid
  const totals = empty ? undefined : quote?.totals
  const chooseTable = (table: string) => cart.update({ table, fulfillment: 'dine_in' })

  return (
    <aside className="h-full min-h-0 flex flex-col bg-[var(--cms-card-bg)] border-l border-[var(--lito-border)]" aria-label="Current order">
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <h2 className="font-display text-xl text-[var(--text-primary)] m-0 flex-1">Current Order</h2>
        {orderType === 'dine_in' && cart.table && (
          <span className="rounded-full bg-[var(--lito-teal)] px-3 py-1 font-body text-xs font-semibold text-white">T-{cart.table}</span>
        )}
        <Button skin="cms" variant="secondary" size="sm" disabled={empty || busy} onClick={onNewOrder}>New order</Button>
        <Button skin="cms" variant="ghost" size="icon" className="xl:hidden" aria-label="Close basket" onClick={onClose}><X className="w-4 h-4" /></Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 space-y-4 font-body text-sm text-[var(--text-primary)]">
        {shops.length > 0 && (
          <div className="space-y-1">
            <span className="text-xs text-[var(--text-muted)]">Store</span>
            <Select aria-label="Store" value={storeId} onChange={(v) => cart.setStore(v)}
              options={shops.map((s) => ({ value: s.id, label: s.label }))} />
            <p className="m-0 text-xs text-[var(--text-muted)]">
              {shops.find((s) => s.id === storeId)?.address_line}{shops.find((s) => s.id === storeId)?.contact_phone ? ` · ${shops.find((s) => s.id === storeId)?.contact_phone}` : ''}
            </p>
          </div>
        )}
        <CustomerPicker siteId={siteId} loyalty={loyalty} />

        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Order type">
          {orderTypes.map((t) => (
            <button key={t} type="button" aria-pressed={t === orderType} onClick={() => cart.update({ fulfillment: t })}
              className={`shrink-0 flex-1 rounded-full border px-3 py-1.5 font-body text-xs cursor-pointer ${t === orderType
                ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/15 font-semibold text-[var(--text-primary)]' : 'border-[var(--lito-border)] bg-transparent text-[var(--text-muted)]'}`}>
              {FULFILLMENT_LABELS[t]}
            </button>
          ))}
        </div>

        {orderType === 'dine_in' && (tableCount > 0 ? (
          <Select aria-label="Table number" value={cart.table} onChange={chooseTable}
            options={[{ value: '', label: 'Choose a table' }, ...Array.from({ length: tableCount }, (_, i) => String(i + 1)).map((t) => {
              const note = busyTables.data?.[t] ? 'occupied' : ordering.has(t) ? 'ordering' : null
              return { value: t, label: `Table ${t}${note ? ` (${note})` : ''}`, disabled: !!note }
            })]} />
        ) : (
          <input className="cms-input" maxLength={20} placeholder="Table number" aria-label="Table number" value={cart.table} onChange={(e) => chooseTable(e.target.value)} />
        ))}

        {/* The type is set with the courier, so the server sees a delivery even when it is the only order type. */}
        {orderType === 'delivery' && <DeliveryForm key={cart.draftKey} siteId={siteId} />}

        <CartLines quote={current} canPrice={isManager || settings.data?.price_override !== 'manager'} />

        {isManager && (
          <details>
            <summary className="cursor-pointer text-xs text-[var(--text-muted)]">Add an item that is not in the catalogue</summary>
            <form className="flex gap-2 pt-2" onSubmit={(e) => {
              e.preventDefault()
              const price = Math.round(Number(custom.price))
              if (!custom.name.trim() || custom.price === '' || !(price >= 0)) return
              cart.add({ key: `custom:${crypto.randomUUID()}`, name: custom.name.trim(), price, quantity: 1, stock: null })
              setCustom({ name: '', price: '' })
            }}>
              <input className="cms-input" placeholder="Custom item" aria-label="Custom item name" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
              <input className="cms-input" style={{ width: 110 }} type="number" min={0} placeholder="Price" aria-label="Custom item price" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} />
              <Button skin="cms" variant="secondary" size="sm" type="submit">Add</Button>
            </form>
          </details>
        )}
      </div>

      <div className="shrink-0 px-4 py-3 border-t border-[var(--lito-border)] space-y-2 font-body text-sm text-[var(--text-primary)]">
        <PromoPicker siteId={siteId} errors={current?.promo_errors ?? []} />
        {current?.problems.map((p) => <p key={p.message} role="alert" className="m-0 text-xs text-[var(--cms-danger)]">{p.message}</p>)}
        {needsTable && !empty && <p className="m-0 text-xs text-[var(--cms-danger)]">Choose a table first.</p>}
        {!empty && !!quoteError && <p role="alert" className="m-0 text-xs text-[var(--cms-danger)]">{getErrorMessage(quoteError)}</p>}
        <dl className={`m-0 space-y-1 ${pricing ? 'opacity-50' : ''}`}>
          {row('Subtotal', formatIdr(totals?.subtotal ?? 0))}
          {current?.offers.map((o) => <div key={o.name}>{row(o.name, `- ${formatIdr(o.amount)}`)}</div>)}
          {!!totals?.bundle_discount && row('Bundle', `- ${formatIdr(totals.bundle_discount)}`)}
          {row('Discount', totals?.promo_discount || totals?.manual_discount ? `- ${formatIdr(totals.promo_discount + totals.manual_discount)}` : formatIdr(0))}
          {row(totals?.service_rate ? `Service charge ${totals.service_rate}%` : 'Service charge', formatIdr(totals?.service_charge ?? 0))}
          {row(totals?.tax_amount ? (totals.tax_inclusive ? `Includes tax ${totals.tax_rate}%` : `Tax ${totals.tax_rate}%`) : 'Tax', formatIdr(totals?.tax_amount ?? 0))}
          {!!current?.shipping_cost && row('Delivery', formatIdr(current.shipping_cost))}
          {row('Total Payment', formatIdr(totals?.total ?? 0), true)}
        </dl>
        {!!current?.points_to_earn && <p className="m-0 text-xs text-[var(--text-muted)]">Earns {current.points_to_earn} loyalty points</p>}
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="How it is paid">
          {(Object.keys(METHOD_ICONS) as PosPaymentMethod[]).map((m) => {
            const Icon = METHOD_ICONS[m]
            return (
              <button key={m} type="button" aria-pressed={m === method} onClick={() => onMethod(m)}
                className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 font-body text-[11px] text-[var(--text-primary)] cursor-pointer ${m === method
                  ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10' : 'border-[var(--lito-border)] bg-transparent'}`}>
                <Icon className="w-4 h-4" aria-hidden />
                {PAYMENT_LABELS[m]}
              </button>
            )
          })}
        </div>
        <div className="flex gap-2">
          <Button skin="cms" variant="secondary" disabled={empty || busy} onClick={onDiscard}>Cancel order</Button>
          <Button skin="cms" className="flex-1 !rounded-full !py-3" disabled={blocked || busy} onClick={onCharge}>
            {pricing && !empty ? 'Pricing…' : `Charge ${formatIdr(totals?.total ?? 0)}`}
          </Button>
        </div>
      </div>
    </aside>
  )
}
