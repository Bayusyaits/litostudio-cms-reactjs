// Bills the business owes to vendors. Owners and admins add, edit, mark paid and delete; editors only read.
// The server enforces the same split. Marking a bill paid records its expense, so profit and cash flow count it once.
import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, CheckCircle2, Pencil, Plus, Receipt, Trash2, Wallet } from 'lucide-react'
import { Badge, Button, ConfirmDialog, DataTable, EnterpriseDataTable, Select, getErrorMessage, useDebounced, useToast, type BadgeVariant, type EDTColumn } from '@litostudio/ui-cms'
import { StatCard } from '@/components/molecules/StatCard'
import { accountingService, type Bill, type BillInput, type BillStatus, type PaymentMethod } from '@/services/accounting.service'
import { formatIdr } from '@/lib/utils'
import { BillDialog, PayDialog } from './BillDialogs'
import { AGE_COLUMNS } from './ageColumns'
import { usePayablesSummary } from './useAccountingSummary'
import { MONEY_CLASS } from './accounting.format'

const LIMIT = 25
type Row = Bill & Record<string, unknown>
const STATUS: Record<BillStatus, { label: string; variant: BadgeVariant }> = { open: { label: 'Open', variant: 'warning' }, overdue: { label: 'Overdue', variant: 'danger' }, paid: { label: 'Paid', variant: 'success' } }
const FILTERS = [{ value: '', label: 'All bills' }, { value: 'open', label: 'Open' }, { value: 'overdue', label: 'Overdue' }, { value: 'paid', label: 'Paid' }]

export function PayablesSection({ canEdit }: { canEdit: boolean }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [paging, setPaging] = useState({ key: '', offset: 0 })
  const key = `${status}|${q}`
  const offset = paging.key === key ? paging.offset : 0
  const [dialog, setDialog] = useState<Bill | 'new' | null>(null)
  const [paying, setPaying] = useState<Bill | null>(null)
  const [removing, setRemoving] = useState<Bill | null>(null)

  const sum = usePayablesSummary()
  const list = useQuery({
    queryKey: ['accounting', 'bills', status, q, offset],
    queryFn: () => accountingService.getBills({ status: (status || undefined) as BillStatus | undefined, q, page: offset / LIMIT + 1, page_size: LIMIT }),
    placeholderData: keepPreviousData, staleTime: 30_000,
  })
  const cats = useQuery({ queryKey: ['accounting', 'expense-categories'], queryFn: accountingService.getExpenseCategories, enabled: canEdit, staleTime: 60_000 })
  const categories = [...new Set([...(cats.data?.defaults ?? []), ...(cats.data?.custom ?? [])])]

  // Paying a bill adds an expense, and every bill change moves the totals, so all accounting queries are refreshed.
  const done = (message: string) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast.show({ message, variant: 'success' }) }
  const fail = (message: string) => (err: unknown) => toast.show({ message, description: getErrorMessage(err), variant: 'error' })
  const save = useMutation({
    mutationFn: (input: BillInput) => (dialog && dialog !== 'new' ? accountingService.updateBill(dialog.id, input) : accountingService.createBill(input)),
    onSuccess: () => { done(dialog === 'new' ? 'Bill added' : 'Bill saved'); setDialog(null) }, onError: fail('Could not save the bill'),
  })
  const pay = useMutation({
    mutationFn: (input: { paid_on: string; method: PaymentMethod }) => accountingService.payBill(paying!.id, input),
    onSuccess: () => { done('Bill paid and recorded as an expense'); setPaying(null) }, onError: fail('Could not mark the bill paid'),
  })
  const remove = useMutation({ mutationFn: (id: string) => accountingService.deleteBill(id), onSuccess: () => done('Bill deleted'), onError: fail('Could not delete the bill') })

  const s = sum.data
  const columns: EDTColumn<Row>[] = [
    { key: 'due_date', label: 'Due', minWidth: 110 },
    { key: 'vendor', label: 'Vendor', minWidth: 150 },
    { key: 'bill_number', label: 'Bill no.', minWidth: 100, render: (r) => r.bill_number ?? '-' },
    { key: 'amount', label: 'Amount', align: 'right', minWidth: 120, render: (r) => formatIdr(r.amount) },
    { key: 'status', label: 'Status', minWidth: 140, render: (r) => (
      <span className="inline-flex items-center gap-2"><Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
        {r.status === 'overdue' && <span className="font-body text-[11px] text-[var(--text-muted)]">{r.days_overdue} {r.days_overdue === 1 ? 'day' : 'days'} late</span>}
        {r.status === 'paid' && r.paid_on && <span className="font-body text-[11px] text-[var(--text-muted)]">{r.paid_on}</span>}</span>
    ) },
    ...(canEdit ? [{ key: 'actions', label: '', align: 'right' as const, minWidth: 150, render: (r: Row) => (
      <div className="flex justify-end gap-1">
        {r.status !== 'paid' && <Button skin="cms" variant="ghost" size="icon" aria-label={`Mark ${r.vendor} paid`} onClick={() => setPaying(r)}><CheckCircle2 className="w-4 h-4" /></Button>}
        {r.status !== 'paid' && <Button skin="cms" variant="ghost" size="icon" aria-label={`Edit ${r.vendor}`} onClick={() => setDialog(r)}><Pencil className="w-4 h-4" /></Button>}
        <Button skin="cms" variant="ghost" size="icon" aria-label={`Delete ${r.vendor}`} onClick={() => setRemoving(r)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    ) }] : []),
  ]

  return (
    <section id="payables" aria-label="Payables" className="space-y-3 scroll-mt-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Payables</h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Bills you owe to vendors, as of today. A bill becomes an expense when you mark it paid.</p>
      </div>
      {sum.error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">Could not load payables.</p>}
      {s?.truncated && <p role="status" className="font-body text-xs text-[var(--s-draft-fg)] flex items-center gap-1.5"><AlertTriangle size={14} /> Only the first 5,000 open bills are counted.</p>}
      <div className="flex gap-4 flex-wrap">
        <StatCard testId="pay-open" loading={sum.isLoading} icon={Wallet} iconBg="rgba(26,74,90,0.10)" iconColor="var(--lito-teal)"
          label="Owed to vendors" value={formatIdr(s?.open_total ?? 0)} valueClassName={MONEY_CLASS} note={s && `${s.open_count} open bills`} />
        <StatCard testId="pay-overdue" loading={sum.isLoading} icon={AlertTriangle} iconBg="rgba(163,48,40,0.08)" iconColor="var(--s-danger)"
          label="Overdue" value={formatIdr(s?.overdue_total ?? 0)} valueClassName={MONEY_CLASS} note={s && `${s.overdue_count} bills past due`} />
        <StatCard testId="pay-soon" loading={sum.isLoading} icon={CalendarClock} iconBg="rgba(212,168,83,0.12)" iconColor="var(--lito-gold)"
          label="Due in 7 days" value={formatIdr(s?.due_soon_total ?? 0)} valueClassName={MONEY_CLASS} note={s && `${s.due_soon_count} bills`} />
      </div>
      <div className="cms-card overflow-hidden max-w-xl">
        <DataTable data={s?.buckets ?? []} columns={AGE_COLUMNS} keyField="key" loading={sum.isLoading} emptyTitle="No open bills" emptyDescription="Bills you owe appear here." />
      </div>
      {list.isError && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{getErrorMessage(list.error)}</p>}
      <EnterpriseDataTable<Row>
        skin="cms" data={(list.data?.rows ?? []) as Row[]} columns={columns} loading={list.isLoading} searchPlaceholder="Vendor, bill number or note"
        server={{ total: list.data?.total ?? 0, limit: LIMIT, offset, onPageChange: (o) => setPaging({ key, offset: o }), search, onSearchChange: setSearch }}
        emptyIcon={<Receipt />} emptyTitle="No bills" emptyDescription={canEdit ? 'Add a bill to track what you owe and when it is due.' : 'An owner or admin can record vendor bills.'}
        rightToolbar={(
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-36"><Select aria-label="Bill status" value={status} onChange={setStatus} options={FILTERS} /></div>
            {canEdit && <Button skin="cms" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setDialog('new')}>Add bill</Button>}
          </div>
        )}
      />
      {dialog && <BillDialog bill={dialog === 'new' ? null : dialog} categories={categories} saving={save.isPending} onClose={() => setDialog(null)} onSave={(input) => save.mutate(input)} />}
      {paying && <PayDialog bill={paying} saving={pay.isPending} onClose={() => setPaying(null)} onPay={(input) => pay.mutate(input)} />}
      <ConfirmDialog
        open={!!removing} onClose={() => setRemoving(null)} title="Delete this bill?" confirmLabel="Delete" variant="danger"
        description={removing ? `${removing.vendor}, ${formatIdr(removing.amount)} due ${removing.due_date}.${removing.status === 'paid' ? ' Its expense stays in the expenses list; delete that separately if it was a mistake.' : ''}` : ''}
        onConfirm={() => { if (removing) remove.mutate(removing.id); setRemoving(null) }}
        closeIcon={<span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>×</span>}
      />
    </section>
  )
}
