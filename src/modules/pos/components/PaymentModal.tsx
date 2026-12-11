// Records how the money was taken. The cashier collects it; nothing is charged here.
import { useState } from 'react'
import { X } from 'lucide-react'
import { Button, Modal } from '@litostudio/ui-cms'
import type { PosCheckoutOptions, PosPayment, PosPaymentMethod } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { PAYMENT_LABELS } from '../labels'

interface Props { total: number; busy: boolean; initialMethod?: PosPaymentMethod; accounts?: PosCheckoutOptions['accounts']; onConfirm: (payments: PosPayment[]) => void; onFailed?: () => void; onClose: () => void }

export function PaymentModal({ total, busy, initialMethod = 'cash', accounts = [], onConfirm, onFailed, onClose }: Props) {
  const [method, setMethod] = useState<PosPaymentMethod>(initialMethod)
  const [amount, setAmount] = useState('')
  /** Parts already taken, for a split payment. */
  const [parts, setParts] = useState<PosPayment[]>([])
  /** Paid by card, transfer or QRIS and waiting for the cashier to see the money arrive. */
  const [waiting, setWaiting] = useState<PosPayment[] | null>(null)
  const left = total - parts.reduce((s, p) => s + p.amount, 0)
  const tendered = amount === '' ? left : Math.round(Number(amount))
  const change = method === 'cash' ? Math.max(tendered - left, 0) : 0
  const tooMuch = method !== 'cash' && tendered > left
  const complete = tendered >= left
  const canSubmit = total === 0 || (!tooMuch && tendered > 0 && (complete || parts.length < 3))
  // Notes a customer is likely to hand over.
  const quick = [...new Set([left, ...[10_000, 50_000, 100_000].map((n) => Math.ceil(left / n) * n)])]

  const bankAccounts = accounts.map((a) => (
    <p key={`${a.bank_name}${a.account_number}`} className="m-0 text-left rounded-lg border border-[var(--lito-border)] px-3 py-2">
      {a.bank_name} <strong>{a.account_number}</strong><br />a.n. {a.account_name}
    </p>
  ))

  return (
    <Modal open onClose={busy ? () => {} : onClose} title="Payment" subtitle={`Total ${formatIdr(total)}`} closeIcon={<X className="w-4 h-4" aria-label="Close" />}>
      {waiting ? (
        <div className="space-y-3 text-center font-body text-sm text-[var(--text-primary)]">
          <p className="m-0 font-semibold">Waiting for the payment</p>
          {waiting.filter((p) => p.method !== 'cash').map((p, i) => (
            <p key={i} className="m-0">{formatIdr(p.amount)} by {PAYMENT_LABELS[p.method]}</p>
          ))}
          {waiting.some((p) => p.method === 'transfer') && bankAccounts}
          <p className="m-0 text-xs text-[var(--text-muted)]">Check the card machine, banking app or QRIS notification before you confirm.</p>
          <Button skin="cms" className="w-full" disabled={busy} onClick={() => onConfirm(waiting)}>{busy ? 'Saving…' : 'Payment received'}</Button>
          <Button skin="cms" variant="secondary" className="w-full" disabled={busy} onClick={onFailed}>Payment failed</Button>
        </div>
      ) : (
      <form className="space-y-3 font-body text-sm text-[var(--text-primary)]" onSubmit={(e) => {
        e.preventDefault()
        if (!canSubmit || busy) return
        if (total === 0) return onConfirm([])
        const next = [...parts, { method, amount: tendered }]
        if (complete) return next.every((p) => p.method === 'cash') ? onConfirm(next) : setWaiting(next)
        setParts(next)
        setAmount('')
      }}>
        {parts.map((p, i) => (
          <div key={i} className="flex justify-between text-[var(--text-muted)]"><span>Taken by {PAYMENT_LABELS[p.method]}</span><span>{formatIdr(p.amount)}</span></div>
        ))}
        {total > 0 && <>
          {parts.length > 0 && <div className="flex justify-between font-semibold"><span>Still to pay</span><span>{formatIdr(left)}</span></div>}
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Payment method">
            {(Object.keys(PAYMENT_LABELS) as PosPaymentMethod[]).map((m) => (
              <Button key={m} type="button" skin="cms" variant={method === m ? 'primary' : 'secondary'} aria-pressed={method === m} onClick={() => { setMethod(m); setAmount('') }}>{PAYMENT_LABELS[m]}</Button>
            ))}
          </div>
          {method === 'transfer' && bankAccounts}
          <input className="cms-input" type="number" min={0} autoFocus aria-label="Amount received" placeholder={`Amount received (${formatIdr(left)})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          {method === 'cash' && (
            <div className="flex flex-wrap gap-2">
              {quick.map((q) => <Button key={q} type="button" skin="cms" variant="secondary" size="sm" onClick={() => setAmount(String(q))}>{formatIdr(q)}</Button>)}
            </div>
          )}
          {change > 0 && <div className="flex justify-between font-semibold text-lg"><span>Change</span><span>{formatIdr(change)}</span></div>}
          {tooMuch && <p role="alert" className="m-0 text-[var(--cms-danger)]">Only cash can be more than the amount due.</p>}
        </>}
        <Button skin="cms" type="submit" className="w-full" disabled={busy || !canSubmit}>
          {busy ? 'Saving…' : total === 0 ? 'Complete free sale' : complete ? 'Money received · complete sale' : `Take ${formatIdr(tendered)}, then the rest`}
        </Button>
      </form>
      )}
    </Modal>
  )
}
