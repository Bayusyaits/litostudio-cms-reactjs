// Add or edit a vendor bill, and mark one paid. The server checks everything again.
import { useState } from 'react'
import { Combobox, Input, Select } from '@litostudio/ui-cms'
import { FormDialog } from '@/components/molecules/FormDialog'
import type { Bill, BillInput, PaymentMethod } from '@/services/accounting.service'
import { METHODS, TZ } from './accounting.format'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())
const plusDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

export function BillDialog({ bill, categories, saving, onClose, onSave }: {
  bill: Bill | null; categories: string[]; saving: boolean; onClose: () => void; onSave: (input: BillInput) => void
}) {
  const [vendor, setVendor] = useState(bill?.vendor ?? '')
  const [number, setNumber] = useState(bill?.bill_number ?? '')
  const [category, setCategory] = useState(bill?.category ?? 'Other Expenses')
  const [amount, setAmount] = useState(bill ? String(bill.amount) : '')
  const [billDate, setBillDate] = useState(bill?.bill_date ?? today())
  const [dueDate, setDueDate] = useState(bill?.due_date ?? plusDays(today(), 30))
  const [notes, setNotes] = useState(bill?.notes ?? '')
  const [error, setError] = useState('')

  const submit = () => {
    const value = Number(amount)
    if (!vendor.trim()) return setError('Enter the vendor.')
    if (!category.trim()) return setError('Choose or type a category.')
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount above zero.')
    if (!billDate || !dueDate || dueDate < billDate) return setError('The due date cannot be before the bill date.')
    setError('')
    onSave({ site_id: bill?.site_id ?? null, vendor: vendor.trim(), bill_number: number.trim() || null, category: category.trim(), amount: value, bill_date: billDate, due_date: dueDate, notes: notes.trim() || null })
  }
  return (
    <FormDialog title={bill ? 'Edit bill' : 'Add bill'} saving={saving} saveLabel={bill ? 'Save changes' : 'Add bill'} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="cms-label" htmlFor="bill-vendor">Vendor</label>
          <Input id="bill-vendor" placeholder="e.g. PT Sinar Percetakan" maxLength={120} value={vendor} onChange={(e) => setVendor(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="bill-number">Bill number</label>
          <Input id="bill-number" maxLength={60} placeholder="Optional" value={number} onChange={(e) => setNumber(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="bill-category">Expense category</label>
          <Combobox allowCustom id="bill-category" aria-label="Expense category" value={category} onChange={setCategory} options={categories.map((c) => ({ value: c, label: c }))} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="bill-amount">Amount (IDR)</label>
          <Input id="bill-amount" placeholder="1500000" type="number" min="0" step="1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="bill-date">Bill date</label>
          <Input id="bill-date" type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="bill-due">Due date</label>
          <Input id="bill-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1">
        <label className="cms-label" htmlFor="bill-notes">Notes</label>
        <textarea id="bill-notes" placeholder="e.g. Invoice INV-0421, due end of month" className="cms-input" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <p className="font-body text-xs text-[var(--text-muted)]">The bill is not a cost yet. When you mark it paid, it is recorded as an expense in this category on the day you paid.</p>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{error}</p>}
    </FormDialog>
  )
}

export function PayDialog({ bill, saving, onClose, onPay }: {
  bill: Bill; saving: boolean; onClose: () => void; onPay: (input: { paid_on: string; method: PaymentMethod }) => void
}) {
  const [paidOn, setPaidOn] = useState(today())
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer')
  const [error, setError] = useState('')
  const submit = () => {
    if (!paidOn || paidOn > today()) return setError('The payment date cannot be empty or in the future.')
    if (paidOn < bill.bill_date) return setError('The payment date cannot be before the bill date.')
    setError('')
    onPay({ paid_on: paidOn, method })
  }
  return (
    <FormDialog title="Mark bill paid" saving={saving} saveLabel="Mark paid" onClose={onClose} onSubmit={submit}>
      <p className="font-body text-sm text-[var(--text-primary)]">{bill.vendor}{bill.bill_number ? `, ${bill.bill_number}` : ''}. It will be recorded as an expense in {bill.category}.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="cms-label" htmlFor="pay-date">Paid on</label>
          <Input id="pay-date" type="date" max={today()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label">Paid with</label>
          <Select aria-label="Paid with" value={method} onChange={(v) => setMethod(v as PaymentMethod)} options={METHODS} />
        </div>
      </div>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{error}</p>}
    </FormDialog>
  )
}
