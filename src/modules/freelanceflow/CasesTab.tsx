// Complaints and warranty claims on this site. The merchant answers and adds evidence; deciding a dispute is the platform's job.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DataTable, Modal, useToast, getErrorMessage, type DataTableColumn as Column } from '@litostudio/ui-cms'
import { freelanceflowService, type FfCase } from '@/services/freelanceflow.service'
import { label, money } from './format'

const date = (s: string) => new Date(s).toLocaleDateString('id-ID')
const who = (a: string) => (a === 'customer' ? 'Customer' : a === 'staff' ? 'Freelancer / platform' : 'System')

function CaseDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [message, setMessage] = useState('')
  const [url, setUrl] = useState('')
  const detail = useQuery({ queryKey: ['ff-case', id], queryFn: () => freelanceflowService.getCase(id) })
  const c = detail.data?.case
  const answer = useMutation({
    mutationFn: () => freelanceflowService.answerCase(id, c?.status === 'open' ? 'respond' : 'message', { message: message.trim(), ...(url.trim() ? { url: url.trim() } : {}) }),
    onSuccess: () => {
      setMessage(''); setUrl('')
      void qc.invalidateQueries({ queryKey: ['ff-case', id] }); void qc.invalidateQueries({ queryKey: ['ff-cases'] })
      toast.show({ message: 'Sent.', variant: 'success' })
    },
    onError: (err) => toast.show({ message: getErrorMessage(err), variant: 'error' }),
  })
  const live = c && ['open', 'responded', 'in_review'].includes(c.status)

  return (
    <Modal open onClose={onClose} title={c?.title ?? 'Case'} closeIcon={<span aria-hidden>×</span>}>
      {detail.isError && <p role="alert" className="font-body text-sm text-red-600">{getErrorMessage(detail.error)}</p>}
      {c && (
        <div className="space-y-3">
          <p className="font-body text-xs text-[var(--text-muted)]">
            {label(c.case_type)} · {label(c.status)}{c.amount_disputed > 0 && ` · ${money(c.amount_disputed)} disputed, held from your balance until resolved`}
            {c.status === 'open' && ` · answer by ${date(c.response_due_at)} or it goes to platform review`}
          </p>
          <p className="font-body text-sm">{c.description}</p>
          {c.decision_reason && <p className="font-body text-sm"><strong>Decision:</strong> {c.decision_reason}{c.refund_amount ? ` · Refund ${money(c.refund_amount)}` : ''}</p>}
          <ul className="space-y-1">
            {detail.data!.messages.map((m) => (
              <li key={m.id} className="font-body text-sm"><strong>{who(m.actor_type)}:</strong> {m.message} {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer">link</a>}</li>
            ))}
          </ul>
          {live && (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (message.trim()) answer.mutate() }}>
              <textarea className="cms-input" rows={3} aria-label="Your message" placeholder={c.status === 'open' ? 'Your answer to the customer' : 'Add a message or evidence'} value={message} onChange={(e) => setMessage(e.target.value)} />
              <input className="cms-input" aria-label="Link" placeholder="Link to evidence or the corrected work, https://… (optional)" value={url} onChange={(e) => setUrl(e.target.value)} />
              <button type="submit" className="cms-btn cms-btn-primary cms-btn-sm" disabled={answer.isPending || !message.trim()}>{c.status === 'open' ? 'Send answer' : 'Send message'}</button>
            </form>
          )}
        </div>
      )}
    </Modal>
  )
}

export function CasesTab({ siteId }: { siteId: string }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const cases = useQuery({ queryKey: ['ff-cases', siteId], queryFn: () => freelanceflowService.listCases({ site_id: siteId }) })

  const columns: Column<FfCase>[] = [
    { key: 'title', header: 'Case', render: (c) => (
      <div><p className="font-body text-sm font-medium">{c.title}</p><p className="font-body text-xs text-[var(--text-muted)]">{label(c.case_type)} · {date(c.created_at)}</p></div>
    ) },
    { key: 'amount', header: 'On hold', width: '140px', render: (c) => <span className="font-body text-sm">{c.held_amount > 0 ? money(c.held_amount) : '—'}</span> },
    { key: 'status', header: 'Status', width: '130px', render: (c) => <span className="cms-btn cms-btn-ghost cms-btn-sm cursor-default">{label(c.status)}</span> },
    { key: 'actions', header: '', width: '200px', render: (c) => (
      <div className="flex gap-2">
        <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" onClick={() => setOpenId(c.id)}>{c.status === 'open' ? 'Answer' : 'Open'}</button>
        <Link className="cms-btn cms-btn-ghost cms-btn-sm" to={`/freelanceflow/projects/${c.subject_id}`}>Project</Link>
      </div>
    ) },
  ]

  if (cases.isError) return <p role="alert" className="font-body text-sm text-red-600">{getErrorMessage(cases.error)}</p>
  return (
    <>
      <div className="cms-card overflow-hidden">
        <DataTable data={cases.data ?? []} columns={columns} keyField="id" loading={cases.isLoading} emptyTitle="No complaints or warranty claims" emptyDescription="A customer can report a problem from their project page" />
      </div>
      {openId && <CaseDialog id={openId} onClose={() => setOpenId(null)} />}
    </>
  )
}
