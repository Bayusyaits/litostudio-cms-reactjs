// Quotations and projects for service businesses. Backend: apps/backend/src/modules/freelanceflow.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DataTable, useToast, useWebsiteStore, getErrorMessage, type DataTableColumn as Column } from '@litostudio/ui-cms'
import { freelanceflowService, type Project, type Quotation } from '@/services/freelanceflow.service'
import { QuotationForm } from './QuotationForm'
import { FinanceTab } from './FinanceTab'
import { CasesTab } from './CasesTab'
import { customerUrl, label, money } from './format'

type Tab = 'quotations' | 'projects' | 'cases' | 'finance'

export default function FreelanceFlowPage() {
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('quotations')
  const [creating, setCreating] = useState(false)
  const siteId = activeSite?.id

  const quotations = useQuery({
    queryKey: ['ff-quotations', siteId], queryFn: () => freelanceflowService.listQuotations({ site_id: siteId }), enabled: !!siteId && tab === 'quotations',
  })
  const projects = useQuery({
    queryKey: ['ff-projects', siteId], queryFn: () => freelanceflowService.listProjects({ site_id: siteId }), enabled: !!siteId && tab === 'projects',
  })

  const send = useMutation({
    mutationFn: (id: string) => freelanceflowService.sendQuotation(id),
    onSuccess: async (q) => {
      void qc.invalidateQueries({ queryKey: ['ff-quotations'] })
      const url = customerUrl(activeSite?.domain, q.customer_path)
      if (!url) { toast.show({ message: 'Sent, but this website has no domain yet, so there is no customer link to copy.', variant: 'info' }); return }
      try { await navigator.clipboard.writeText(url); toast.show({ message: 'Sent. Customer link copied.', variant: 'success' }) }
      catch { toast.show({ message: `Sent. Customer link: ${url}`, variant: 'success' }) }
    },
    onError: (err) => toast.show({ message: getErrorMessage(err), variant: 'error' }),
  })
  const cancel = useMutation({
    mutationFn: (id: string) => freelanceflowService.cancelQuotation(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['ff-quotations'] }),
    onError: (err) => toast.show({ message: getErrorMessage(err), variant: 'error' }),
  })

  const quotationColumns: Column<Quotation>[] = [
    { key: 'title', header: 'Quotation', render: (q) => (
      <div><p className="font-body text-sm font-medium">{q.title}</p><p className="font-body text-xs text-[var(--text-muted)]">{q.customer_name} · {q.customer_email}</p></div>
    ) },
    { key: 'total', header: 'Total', width: '140px', render: (q) => <span className="font-body text-sm">{money(q.total_amount, q.currency)}</span> },
    { key: 'status', header: 'Status', width: '120px', render: (q) => <span className="cms-btn cms-btn-ghost cms-btn-sm cursor-default">{label(q.status)}</span> },
    { key: 'actions', header: '', width: '180px', render: (q) => (
      <div className="flex gap-2">
        {q.status === 'draft' && <button type="button" className="cms-btn cms-btn-primary cms-btn-sm" disabled={send.isPending} onClick={() => send.mutate(q.id)}>Send</button>}
        {['draft', 'sent', 'viewed'].includes(q.status) && <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" disabled={cancel.isPending} onClick={() => cancel.mutate(q.id)}>Withdraw</button>}
      </div>
    ) },
  ]

  const projectColumns: Column<Project>[] = [
    { key: 'name', header: 'Project', render: (p) => (
      <div><p className="font-body text-sm font-medium">{p.name}</p><p className="font-body text-xs text-[var(--text-muted)]">{p.customer_name}</p></div>
    ) },
    { key: 'status', header: 'Status', width: '150px', render: (p) => <span className="cms-btn cms-btn-ghost cms-btn-sm cursor-default">{label(p.status)}</span> },
    { key: 'open', header: '', width: '100px', render: (p) => <Link className="cms-btn cms-btn-ghost cms-btn-sm" to={`/freelanceflow/projects/${p.id}`}>Open</Link> },
  ]

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">FreelanceFlow</h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Quote a client, agree the scope, get paid by milestone.</p>
        </div>
        {tab === 'quotations' && siteId && <button type="button" className="cms-btn cms-btn-primary cms-btn-sm" onClick={() => setCreating(true)}>New quotation</button>}
      </div>

      <div className="flex gap-2" role="tablist">
        {(['quotations', 'projects', 'cases', 'finance'] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`cms-btn cms-btn-sm ${tab === t ? 'cms-btn-primary' : 'cms-btn-ghost'}`} onClick={() => setTab(t)}>{label(t)}</button>
        ))}
      </div>

      {tab === 'finance' ? (
        siteId ? <FinanceTab siteId={siteId} /> : null
      ) : tab === 'cases' ? (
        siteId ? <CasesTab siteId={siteId} /> : null
      ) : (
      <div className="cms-card overflow-hidden">
        {tab === 'quotations' ? (
          <DataTable data={quotations.data ?? []} columns={quotationColumns} keyField="id" loading={quotations.isLoading} emptyTitle="No quotations yet" emptyDescription="Create a draft, send it, and the client can accept online" />
        ) : (
          <DataTable data={projects.data ?? []} columns={projectColumns} keyField="id" loading={projects.isLoading} emptyTitle="No projects yet" emptyDescription="A project appears when a client accepts a quotation" />
        )}
      </div>
      )}

      {siteId && <QuotationForm siteId={siteId} open={creating} onClose={() => setCreating(false)} />}
    </div>
  )
}
