// Business expenses for the period. Owners and admins add, edit and delete; editors only read.
// The server enforces the same split, so hiding the buttons is only a convenience.
import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Paperclip, Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { Button, ConfirmDialog, EnterpriseDataTable, getErrorMessage, useDebounced, useToast, type EDTColumn } from '@litostudio/ui-cms'
import { accountingService, type Expense, type ExpenseInput } from '@/services/accounting.service'
import { formatIdr } from '@/lib/utils'
import { ExpenseDialog } from './ExpenseDialog'
import { METHODS, rangeKey, rangeParams, rangeValid, type RangeSel } from './accounting.format'

const LIMIT = 25
type Row = Expense & Record<string, unknown>
const methodLabel = (m: string) => METHODS.find((x) => x.value === m)?.label ?? m

export function ExpensesSection({ range, canEdit }: { range: RangeSel; canEdit: boolean }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [paging, setPaging] = useState({ key: '', offset: 0 })
  const filterKey = `${rangeKey(range)}|${q}`
  const offset = paging.key === filterKey ? paging.offset : 0
  const [dialog, setDialog] = useState<Expense | 'new' | null>(null)
  const [removing, setRemoving] = useState<Expense | null>(null)

  const list = useQuery({
    queryKey: ['accounting', 'expenses', rangeKey(range), q, offset],
    queryFn: () => accountingService.getExpenses({ ...rangeParams(range), q, page: offset / LIMIT + 1, page_size: LIMIT }),
    enabled: rangeValid(range), placeholderData: keepPreviousData, staleTime: 30_000,
  })
  const cats = useQuery({ queryKey: ['accounting', 'expense-categories'], queryFn: accountingService.getExpenseCategories, enabled: canEdit, staleTime: 60_000 })
  const categories = [...new Set([...(cats.data?.defaults ?? []), ...(cats.data?.custom ?? [])])]

  // Profit and loss and the dashboard cards read expenses too, so every accounting query is refreshed.
  const done = (message: string) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast.show({ message, variant: 'success' }) }
  const fail = (message: string) => (err: unknown) => toast.show({ message, description: getErrorMessage(err), variant: 'error' })
  const save = useMutation({
    mutationFn: (input: ExpenseInput) => (dialog && dialog !== 'new' ? accountingService.updateExpense(dialog.id, input) : accountingService.createExpense(input)),
    onSuccess: () => { done(dialog === 'new' ? 'Expense added' : 'Expense saved'); setDialog(null) },
    onError: fail('Could not save the expense'),
  })
  const remove = useMutation({
    mutationFn: (id: string) => accountingService.deleteExpense(id),
    onSuccess: () => done('Expense deleted'), onError: fail('Could not delete the expense'),
  })

  const columns: EDTColumn<Row>[] = [
    { key: 'expense_date', label: 'Date', minWidth: 110 },
    { key: 'category', label: 'Category', minWidth: 170 },
    { key: 'vendor', label: 'Vendor', minWidth: 130, render: (r) => r.vendor ?? '-' },
    { key: 'payment_method', label: 'Paid with', minWidth: 110, render: (r) => methodLabel(r.payment_method) },
    { key: 'amount', label: 'Amount', align: 'right', minWidth: 120, render: (r) => formatIdr(r.amount) },
    { key: 'receipt_url', label: 'Receipt', minWidth: 80, render: (r) => (r.receipt_url
      ? <a href={r.receipt_url} target="_blank" rel="noopener noreferrer" aria-label={`Receipt for ${r.category}`} className="inline-flex text-[var(--lito-teal)]"><Paperclip className="w-4 h-4" /></a> : '-') },
    ...(canEdit ? [{ key: 'actions', label: '', align: 'right' as const, minWidth: 90, render: (r: Row) => (
      <div className="flex justify-end gap-1">
        <Button skin="cms" variant="ghost" size="icon" aria-label={`Edit ${r.category}`} onClick={() => setDialog(r)}><Pencil className="w-4 h-4" /></Button>
        <Button skin="cms" variant="ghost" size="icon" aria-label={`Delete ${r.category}`} onClick={() => setRemoving(r)}><Trash2 className="w-4 h-4" /></Button>
      </div>
    ) }] : []),
  ]

  return (
    <section id="expenses" aria-label="Expenses" className="space-y-3 scroll-mt-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Expenses</h2>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
          Costs dated in the period{list.data ? `: ${formatIdr(list.data.total_amount)} across ${list.data.total} entries` : ''}.
        </p>
      </div>
      {list.isError && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{getErrorMessage(list.error)}</p>}
      <EnterpriseDataTable<Row>
        skin="cms" data={(list.data?.rows ?? []) as Row[]} columns={columns} loading={list.isLoading}
        searchPlaceholder="Category, vendor or note"
        server={{ total: list.data?.total ?? 0, limit: LIMIT, offset, onPageChange: (o) => setPaging({ key: filterKey, offset: o }), search, onSearchChange: setSearch }}
        emptyIcon={<Receipt />} emptyTitle="No expenses in this period"
        emptyDescription={canEdit ? 'Add rent, supplies, salaries and other costs to see profit.' : 'An owner or admin can record expenses.'}
        rightToolbar={canEdit ? <Button skin="cms" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setDialog('new')}>Add expense</Button> : undefined}
      />
      {dialog && (
        <ExpenseDialog expense={dialog === 'new' ? null : dialog} categories={categories} saving={save.isPending}
          onClose={() => setDialog(null)} onSave={(input) => save.mutate(input)} />
      )}
      <ConfirmDialog
        open={!!removing} onClose={() => setRemoving(null)} title="Delete this expense?" confirmLabel="Delete" variant="danger"
        description={removing ? `${removing.category}, ${formatIdr(removing.amount)} on ${removing.expense_date}. It leaves profit and loss straight away.` : ''}
        onConfirm={() => { if (removing) remove.mutate(removing.id); setRemoving(null) }}
        closeIcon={<span aria-hidden style={{ fontSize: 16, lineHeight: 1 }}>×</span>}
      />
    </section>
  )
}
