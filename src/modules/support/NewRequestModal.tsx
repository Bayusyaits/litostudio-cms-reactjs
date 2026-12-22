// "Contact Lito Studio support": category, subject, details, optional related item and files (Shopify Help style).
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Modal, mediaService, getErrorMessage, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import { X } from 'lucide-react'
import { supportService, type TicketAttachment, type TicketPriority, type NewRequest } from '@/services/support.service'

const REFERENCES: { value: NonNullable<NewRequest['reference_type']>; label: string }[] = [
  { value: 'domain', label: 'Domain' }, { value: 'invoice', label: 'Invoice' }, { value: 'order', label: 'Order' },
  { value: 'page', label: 'Page' }, { value: 'product', label: 'Product' }, { value: 'other', label: 'Other' },
]
const PRIORITIES: { value: TicketPriority; label: string }[] = [
  { value: 'low', label: 'Low: a question' }, { value: 'medium', label: 'Medium: something is not working as expected' },
  { value: 'high', label: 'High: an important feature is broken' }, { value: 'urgent', label: 'Urgent: my website or checkout is down' },
]

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="cms-label">{label}</label>
      {children}
      {hint && <p className="font-body text-xs text-[var(--text-muted)]">{hint}</p>}
    </div>
  )
}

const empty = { category: '', subject: '', body: '', priority: 'medium' as TicketPriority, reference_type: '' as '' | NonNullable<NewRequest['reference_type']>, reference_id: '' }

export function NewRequestModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { activeSite } = useWebsiteStore()
  const [form, setForm] = useState(empty)
  const [files, setFiles] = useState<TicketAttachment[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const categories = useQuery({ queryKey: ['support', 'categories', 'platform'], queryFn: () => supportService.categories('platform'), enabled: open, staleTime: 10 * 60_000 })

  const create = useMutation({
    mutationFn: () => supportService.create({
      category: form.category, subject: form.subject, body: form.body, priority: form.priority,
      ...(form.reference_id.trim() ? { reference_type: form.reference_type || 'other', reference_id: form.reference_id.trim() } : {}),
      ...(files.length ? { attachments: files } : {}),
    }),
    onSuccess: (t) => {
      void qc.invalidateQueries({ queryKey: ['support'] })
      toast.show({ message: `Request ${t.number} sent to Lito Studio.`, variant: 'success' })
      setForm(empty); setFiles([]); onClose()
    },
  })

  const set = <K extends keyof typeof empty>(k: K, v: (typeof empty)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const valid = form.category && form.subject.trim().length >= 3 && form.body.trim().length >= 5

  const attach = async (file: File | undefined) => {
    if (!file) return
    setUploading(true); setUploadError(null)
    try { const m = await mediaService.upload(file, { folder: 'support', site_id: activeSite?.id, source_module: 'support' }); if (!m.cdn_url) throw new Error('Upload failed. Try again.'); const url = m.cdn_url; setFiles((x) => [...x, { url, name: file.name, size: file.size }]) }
    catch (e) { setUploadError(getErrorMessage(e)) } finally { setUploading(false) }
  }

  const selected = categories.data?.find((c) => c.slug === form.category)
  return (
    <Modal open={open} onClose={onClose} width={560} closeIcon={<X className="w-4 h-4" />} title="Contact Lito Studio support" subtitle="Tell us what you need. We reply here and by email.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid && !create.isPending) create.mutate() }}>
        <Field id="sr-category" label="What do you need help with?" hint={selected?.description ?? undefined}>
          <select id="sr-category" className="cms-input" value={form.category} onChange={(e) => set('category', e.target.value)} required>
            <option value="">Choose a category</option>
            {categories.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </Field>
        <Field id="sr-subject" label="Subject">
          <input id="sr-subject" className="cms-input" value={form.subject} maxLength={200} onChange={(e) => set('subject', e.target.value)} placeholder="A short summary" required />
        </Field>
        <Field id="sr-priority" label="Priority">
          <select id="sr-priority" className="cms-input" value={form.priority} onChange={(e) => set('priority', e.target.value as TicketPriority)}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field id="sr-reftype" label="Related to (optional)">
            <select id="sr-reftype" className="cms-input" value={form.reference_type} onChange={(e) => set('reference_type', e.target.value as typeof form.reference_type)}>
              <option value="">Nothing specific</option>
              {REFERENCES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </Field>
          <Field id="sr-refid" label="Name or number">
            <input id="sr-refid" className="cms-input" value={form.reference_id} maxLength={120} onChange={(e) => set('reference_id', e.target.value)} placeholder="shop.example.com, INV-0042" />
          </Field>
        </div>
        <Field id="sr-body" label="Details">
          <textarea id="sr-body" className="cms-input" rows={6} value={form.body} maxLength={5000} onChange={(e) => set('body', e.target.value)} placeholder="What happened, what you expected, and the steps to reproduce it." required />
        </Field>
        <Field id="sr-file" label="Attachments (images or PDF, up to 5)">
          <input id="sr-file" type="file" className="font-body text-xs" accept="image/*,application/pdf" disabled={uploading || files.length >= 5} onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = '' }} />
          {files.length > 0 && (
            <ul className="list-none p-0 m-0 mt-1 space-y-1 font-body text-xs">
              {files.map((f) => (
                <li key={f.url} className="flex items-center justify-between gap-2"><span className="truncate">{f.name}</span>
                  <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" onClick={() => setFiles((x) => x.filter((y) => y.url !== f.url))}>Remove</button></li>
              ))}
            </ul>
          )}
          {uploadError && <p role="alert" className="font-body text-xs text-[var(--s-danger)]">{uploadError}</p>}
        </Field>
        {create.error && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{getErrorMessage(create.error)}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" disabled={create.isPending} onClick={onClose}>Cancel</button>
          <button type="submit" className="cms-btn cms-btn-primary cms-btn-sm" disabled={!valid || create.isPending || uploading}>{create.isPending ? 'Sending…' : 'Send request'}</button>
        </div>
      </form>
    </Modal>
  )
}
