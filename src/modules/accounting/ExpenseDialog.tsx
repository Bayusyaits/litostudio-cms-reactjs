// Add or edit one expense. The server validates everything again; this only keeps obvious mistakes from being sent.
import { useState } from 'react'
import { Combobox, ImageUploader, Input, Select, draftMediaStore } from '@litostudio/ui-cms'
import { FormDialog } from '@/components/molecules/FormDialog'
import type { Expense, ExpenseInput, PaymentMethod } from '@/services/accounting.service'
import { METHODS, TZ } from './accounting.format'

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date())

export function ExpenseDialog({ expense, categories, saving, onClose, onSave }: {
  expense: Expense | null
  categories: string[]
  saving: boolean
  onClose: () => void
  onSave: (input: ExpenseInput) => void
}) {
  const [category, setCategory] = useState(expense?.category ?? '')
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [date, setDate] = useState(expense?.expense_date ?? today())
  const [method, setMethod] = useState<PaymentMethod>(expense?.payment_method ?? 'cash')
  const [vendor, setVendor] = useState(expense?.vendor ?? '')
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [receipt, setReceipt] = useState<string | null>(expense?.receipt_url ?? null)
  const [error, setError] = useState('')

  const submit = async () => {
    const value = Number(amount)
    if (!category.trim()) return setError('Choose or type a category.')
    if (!Number.isFinite(value) || value <= 0) return setError('Enter an amount above zero.')
    if (!date || date > today()) return setError('The date cannot be empty or in the future.')
    setError('')
    // A receipt picked in this form is only a preview until now; save uploads it and gives the real URL.
    const receipt_url = receipt ? await draftMediaStore.resolveUrl(receipt) : null
    onSave({
      site_id: expense?.site_id ?? null, category: category.trim(), amount: value, expense_date: date, payment_method: method,
      vendor: vendor.trim() || null, notes: notes.trim() || null, receipt_url,
    })
  }

  return (
    <FormDialog title={expense ? 'Edit expense' : 'Add expense'} saving={saving} saveLabel={expense ? 'Save changes' : 'Add expense'} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="cms-label" htmlFor="exp-category">Category</label>
          <Combobox allowCustom id="exp-category" aria-label="Category" placeholder="Choose or type a category" value={category} onChange={setCategory}
            options={categories.map((c) => ({ value: c, label: c }))} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="exp-amount">Amount (IDR)</label>
          <Input id="exp-amount" placeholder="150000" type="number" min="0" step="1" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label" htmlFor="exp-date">Date</label>
          <Input id="exp-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <label className="cms-label">Paid with</label>
          <Select aria-label="Paid with" value={method} onChange={(v) => setMethod(v as PaymentMethod)} options={METHODS} />
        </div>
      </div>
      <div className="space-y-1">
        <label className="cms-label" htmlFor="exp-vendor">Vendor</label>
        <Input id="exp-vendor" maxLength={120} placeholder="Who was paid" value={vendor} onChange={(e) => setVendor(e.target.value)} />
      </div>
      <div className="space-y-1">
        <label className="cms-label" htmlFor="exp-notes">Notes</label>
        <textarea id="exp-notes" placeholder="e.g. Studio rent for December" className="cms-input" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div className="space-y-1">
        <label className="cms-label">Receipt</label>
        <ImageUploader value={receipt} onChange={setReceipt} folder="expenses" />
      </div>
      {error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{error}</p>}
    </FormDialog>
  )
}
