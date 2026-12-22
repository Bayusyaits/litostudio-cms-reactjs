// Earnings and payouts for one site. Amounts, commission and eligibility are all decided by the backend; this only displays them.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DataTable, formatDateTime, getErrorMessage, type DataTableColumn as Column, useToast } from '@litostudio/ui-cms'
import { freelanceflowService, type LedgerEntry, type Payout } from '@/services/freelanceflow.service'
import { label, money } from './format'

const date = (s: string) => formatDateTime(s)

export function FinanceTab({ siteId }: { siteId: string }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [amount, setAmount] = useState('')
  const finance = useQuery({ queryKey: ['ff-finance', siteId], queryFn: () => freelanceflowService.getFinance(siteId) })
  const refresh = () => void qc.invalidateQueries({ queryKey: ['ff-finance', siteId] })
  const fail = (err: unknown) => toast.show({ message: getErrorMessage(err), variant: 'error' })

  const request = useMutation({
    mutationFn: () => freelanceflowService.requestPayout(siteId, Number(amount)),
    onSuccess: () => { setAmount(''); refresh(); toast.show({ message: 'Payout requested.', variant: 'success' }) },
    onError: fail,
  })
  const cancel = useMutation({
    mutationFn: (id: string) => freelanceflowService.cancelPayout(id),
    onSuccess: refresh, onError: fail,
  })

  const f = finance.data
  const value = Number(amount)
  const canRequest = !!f && f.has_payout_account && value > 0 && !request.isPending

  const payoutColumns: Column<Payout>[] = [
    { key: 'requested_at', header: 'Requested', width: '120px', render: (p) => <span className="font-body text-sm">{date(p.requested_at)}</span> },
    { key: 'amount', header: 'Amount', width: '150px', render: (p) => <span className="font-body text-sm">{money(p.amount, p.currency)}</span> },
    { key: 'status', header: 'Status', render: (p) => (
      <div><span className="cms-btn cms-btn-ghost cms-btn-sm cursor-default">{label(p.status)}</span>{p.bank_ref && <span className="font-body text-xs text-[var(--text-muted)] ml-2">Ref {p.bank_ref}</span>}</div>
    ) },
    { key: 'actions', header: '', width: '100px', render: (p) => p.status === 'requested'
      ? <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" disabled={cancel.isPending} onClick={() => cancel.mutate(p.id)}>Cancel</button> : null },
  ]
  const ledgerColumns: Column<LedgerEntry>[] = [
    { key: 'created_at', header: 'Date', width: '120px', render: (e) => <span className="font-body text-sm">{date(e.created_at)}</span> },
    { key: 'entry_type', header: 'Entry', render: (e) => <span className="font-body text-sm">{label(e.entry_type)}</span> },
    { key: 'amount', header: 'Amount', width: '150px', render: (e) => <span className={`font-body text-sm ${e.amount < 0 ? 'text-[var(--text-muted)]' : ''}`}>{money(e.amount, e.currency)}</span> },
    { key: 'available_at', header: 'Available from', width: '140px', render: (e) => <span className="font-body text-xs text-[var(--text-muted)]">{new Date(e.available_at) > new Date() ? date(e.available_at) : 'Now'}</span> },
  ]

  if (finance.isError) return <p role="alert" className="font-body text-sm text-red-600">{getErrorMessage(finance.error)}</p>

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {([['Available', f?.balance.available], ['Pending', f?.balance.pending], ['Paid out', f?.balance.paid_out]] as const).map(([name, v]) => (
          <div key={name} className="cms-card p-4">
            <p className="font-body text-xs text-[var(--text-muted)]">{name}</p>
            <p className="font-display text-xl font-bold">{f ? money(v ?? 0) : '—'}</p>
          </div>
        ))}
      </div>

      {f && (
        <p className="font-body text-xs text-[var(--text-muted)]">
          Platform commission {f.rules.commission_percent}% · earnings are held {f.rules.payout_hold_days} day(s) after payment · minimum payout {money(f.rules.payout_min)}
        </p>
      )}

      <div className="cms-card p-4 flex flex-wrap items-end gap-3">
        <label className="font-body text-sm">Request a payout
          <input aria-label="Payout amount" placeholder="500000" type="number" min="0" className="cms-input block mt-1" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <button type="button" className="cms-btn cms-btn-primary cms-btn-sm" disabled={!canRequest} onClick={() => request.mutate()}>Request payout</button>
        {f && !f.has_payout_account && <p className="font-body text-xs text-[var(--text-muted)]">Add a payout bank account for this site first.</p>}
      </div>

      <div className="cms-card overflow-hidden">
        <DataTable data={f?.payouts ?? []} columns={payoutColumns} keyField="id" loading={finance.isLoading} emptyTitle="No payouts yet" emptyDescription="Request one once you have an available balance" />
      </div>
      <div className="cms-card overflow-hidden">
        <DataTable data={f?.ledger ?? []} columns={ledgerColumns} keyField="id" loading={finance.isLoading} emptyTitle="No earnings yet" emptyDescription="Earnings appear when a client pays a milestone" />
      </div>
    </div>
  )
}
