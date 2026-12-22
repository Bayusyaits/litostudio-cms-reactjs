import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Modal, useToast, getErrorMessage } from '@litostudio/ui-cms'
import { freelanceflowService, type Milestone } from '@/services/freelanceflow.service'
import { money, sumMilestones } from './format'

interface Row { label: string; amount: string; due_days: string }
const blank = (): Row => ({ label: '', amount: '', due_days: '' })

export function QuotationForm({ siteId, open, onClose }: { siteId: string; open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [title, setTitle] = useState('')
  const [scope, setScope] = useState('')
  const [rows, setRows] = useState<Row[]>([blank()])

  const milestones: Milestone[] = rows.map((r) => ({
    label: r.label.trim(), amount: Number(r.amount),
    ...(r.due_days !== '' ? { due_days: Number(r.due_days) } : {}),
  }))
  const valid = !!name.trim() && /\S+@\S+/.test(email) && !!title.trim() && milestones.every((m) => m.label && m.amount > 0)

  const create = useMutation({
    mutationFn: () => freelanceflowService.createQuotation({ site_id: siteId, customer_name: name.trim(), customer_email: email.trim(), title: title.trim(), scope: scope.trim() || undefined, milestones }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['ff-quotations'] })
      toast.show({ message: 'Quotation created', variant: 'success' })
      setName(''); setEmail(''); setTitle(''); setScope(''); setRows([blank()])
      onClose()
    },
    onError: (err) => toast.show({ message: getErrorMessage(err), variant: 'error' }),
  })

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  return (
    <Modal open={open} onClose={onClose} title="New quotation" closeIcon={<span aria-hidden>×</span>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate() }}>
        <input className="cms-input" placeholder="Customer name" aria-label="Customer name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="cms-input" type="email" placeholder="Customer email" aria-label="Customer email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="cms-input" placeholder="Project title" aria-label="Project title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="cms-input" rows={3} placeholder="Scope of work" aria-label="Scope of work" value={scope} onChange={(e) => setScope(e.target.value)} />

        <div className="space-y-2">
          <p className="font-body text-xs font-medium text-[var(--text-muted)]">Payment milestones</p>
          {rows.map((r, i) => (
            <div key={i} className="flex gap-2">
              <input className="cms-input flex-1" placeholder="e.g. Deposit" aria-label={`Milestone ${i + 1} name`} value={r.label} onChange={(e) => setRow(i, { label: e.target.value })} />
              <input className="cms-input w-32" type="number" min={1} placeholder="Amount" aria-label={`Milestone ${i + 1} amount`} value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value })} />
              <input className="cms-input w-24" type="number" min={0} max={365} placeholder="Due (days)" aria-label={`Milestone ${i + 1} due in days`} value={r.due_days} onChange={(e) => setRow(i, { due_days: e.target.value })} />
              {rows.length > 1 && (
                <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" aria-label={`Remove milestone ${i + 1}`} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>×</button>
              )}
            </div>
          ))}
          {rows.length < 20 && <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" onClick={() => setRows((rs) => [...rs, blank()])}>+ Add milestone</button>}
        </div>

        <p className="font-body text-sm">Total: <strong>{money(sumMilestones(milestones.map((m) => ({ amount: m.amount || 0 }))))}</strong></p>
        <div className="flex justify-end gap-2">
          <button disabled={create.isPending} type="button" className="cms-btn cms-btn-ghost cms-btn-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="cms-btn cms-btn-primary cms-btn-sm" disabled={!valid || create.isPending}>Create draft</button>
        </div>
      </form>
    </Modal>
  )
}
