import { useState } from 'react'
import { Button } from '@litostudio/ui-cms'
import type { PosPaymentMethod, PosSale } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'

export interface Charge { payments: { method: PosPaymentMethod; amount: number }[]; customerName: string; customerEmail: string }

const METHODS: { value: PosPaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card machine' }, { value: 'transfer', label: 'Bank transfer' }, { value: 'qris', label: 'QRIS' },
]
const label = (m: PosPaymentMethod) => METHODS.find((x) => x.value === m)!.label

export function ChargePanel({ total, busy, onCharge, onCancel }: { total: number; busy: boolean; onCharge: (c: Charge) => void; onCancel: () => void }) {
  const [method, setMethod] = useState<PosPaymentMethod>('cash')
  const [amount, setAmount] = useState('')
  /** Parts already taken, for a split payment. */
  const [parts, setParts] = useState<Charge['payments']>([])
  const [customer, setCustomer] = useState({ name: '', email: '' })
  const left = total - parts.reduce((s, p) => s + p.amount, 0)
  const tendered = amount === '' ? left : Math.round(Number(amount))
  const change = method === 'cash' ? Math.max(tendered - left, 0) : 0
  const tooMuch = method !== 'cash' && tendered > left
  const complete = !tooMuch && tendered >= left
  // Round-up notes a customer is likely to hand over.
  const quick = [...new Set([left, ...[10_000, 50_000, 100_000].map((n) => Math.ceil(left / n) * n)])]

  return (
    <form className="space-y-2 border-t border-[var(--lito-border)] pt-2 font-body text-sm" onSubmit={(e) => {
      e.preventDefault()
      if (tooMuch || tendered < 0) return
      const next = [...parts, { method, amount: tendered }]
      if (complete) onCharge({ payments: next, customerName: customer.name.trim(), customerEmail: customer.email.trim() })
      else if (tendered > 0 && next.length < 4) { setParts(next); setAmount('') }
    }}>
      <input className="cms-input w-full" placeholder="Customer name (optional)" aria-label="Customer name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
      <input className="cms-input w-full" type="email" placeholder="Customer email (optional)" aria-label="Customer email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} />
      {parts.map((p, i) => <div key={i} className="flex justify-between text-[var(--text-muted)]"><span>Paid by {label(p.method)}</span><span>{formatIdr(p.amount)}</span></div>)}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Payment method">
        {METHODS.map((m) => <Button key={m.value} type="button" skin="cms" variant={method === m.value ? 'primary' : 'secondary'} aria-pressed={method === m.value} onClick={() => { setMethod(m.value); setAmount('') }}>{m.label}</Button>)}
      </div>
      <input className="cms-input w-full" type="number" min={0} aria-label="Amount received" placeholder={`Amount received (${formatIdr(left)})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
      {method === 'cash' && (
        <div className="flex flex-wrap gap-2">{quick.map((q) => <button key={q} type="button" className="underline text-xs" onClick={() => setAmount(String(q))}>{formatIdr(q)}</button>)}</div>
      )}
      {change > 0 && <div className="flex justify-between font-semibold"><span>Change</span><span>{formatIdr(change)}</span></div>}
      {tooMuch && <p className="m-0 text-[var(--sev-crit-fg)]">Only cash can be more than the amount due.</p>}
      <div className="flex gap-2">
        <Button skin="cms" type="button" variant="secondary" onClick={onCancel}>Back</Button>
        <Button skin="cms" type="submit" className="flex-1" disabled={busy || tooMuch}>
          {busy ? 'Saving…' : complete ? 'Money received · complete sale' : `Take ${formatIdr(tendered)}, then the rest`}
        </Button>
      </div>
    </form>
  )
}

export function Receipt({ sale, onNext }: { sale: PosSale; onNext: () => void }) {
  const row = (a: string, b: string, strong = false) => <div className={`flex justify-between gap-3 ${strong ? 'font-semibold' : ''}`}><span>{a}</span><span>{b}</span></div>
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 flex flex-col items-center gap-4">
      <style>{'@media print { body * { visibility: hidden } #pos-receipt, #pos-receipt * { visibility: visible } #pos-receipt { position: absolute; top: 0; left: 0; width: 100%; border: 0 } }'}</style>
      <div id="pos-receipt" className="cms-card p-5 w-full max-w-xs font-body text-sm space-y-1">
        <div className="text-center font-semibold">Receipt #{sale.id.slice(0, 8).toUpperCase()}</div>
        <div className="text-center text-xs text-[var(--text-muted)]">{new Date(sale.created_at).toLocaleString('id-ID')}</div>
        {sale.customer_name && <div className="text-center text-xs">{sale.customer_name}</div>}
        <hr />
        {sale.order_items.map((i, n) => <div key={n}>{row(`${i.quantity} × ${i.name}`, formatIdr(Number(i.total_price)))}</div>)}
        <hr />
        {row('Subtotal', formatIdr(Number(sale.subtotal)))}
        {Number(sale.discount_amount) > 0 && row('Discount', `- ${formatIdr(Number(sale.discount_amount))}`)}
        {row('Total', formatIdr(Number(sale.total_amount)), true)}
        {sale.metadata.payments.map((p) => <div key={p.method}>{row(label(p.method), formatIdr(p.amount))}</div>)}
        {sale.metadata.change > 0 && row('Change', formatIdr(sale.metadata.change))}
      </div>
      <div className="flex gap-2">
        <Button skin="cms" variant="secondary" onClick={() => window.print()}>Print receipt</Button>
        <Button skin="cms" onClick={onNext}>New sale</Button>
      </div>
    </div>
  )
}
