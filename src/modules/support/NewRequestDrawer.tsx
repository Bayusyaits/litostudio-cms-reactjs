// "Contact Lito Studio support": category, subject, details, optional related item and files (Shopify Help style).
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Drawer, mediaService, getErrorMessage, useToast, useWebsiteStore } from '@litostudio/ui-cms'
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

const empty = { category: '', subject: '', body: '', priority: 'medium' as TicketPriority, reference_type: '' as '' | NonNullable<NewRequest['reference_type']>, reference_id: '' }

export function NewRequestDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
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
    <Drawer open={open} onClose={onClose} closeIcon={<X className="w-4 h-4" />} title="Contact Lito Studio support" subtitle="Tell us what you need. We reply here and by email."
      footer={<>
        <Button skin="cms" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button skin="cms" disabled={!valid || create.isPending || uploading} onClick={() => create.mutate()}>Send request</Button>
      </>}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate() }}>
        <label className="font-body text-xs block">What do you need help with?
          <select className="cms-input mt-1 w-full" value={form.category} onChange={(e) => set('category', e.target.value)} required>
            <option value="">Choose a category</option>
            {categories.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </label>
        {selected?.description && <p className="font-body text-xs text-[var(--text-muted)]">{selected.description}</p>}
        <label className="font-body text-xs block">Subject
          <input className="cms-input mt-1 w-full" value={form.subject} maxLength={200} onChange={(e) => set('subject', e.target.value)} placeholder="A short summary" required />
        </label>
        <label className="font-body text-xs block">Priority
          <select className="cms-input mt-1 w-full" value={form.priority} onChange={(e) => set('priority', e.target.value as TicketPriority)}>
            {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="font-body text-xs block">Related to (optional)
            <select className="cms-input mt-1 w-full" value={form.reference_type} onChange={(e) => set('reference_type', e.target.value as typeof form.reference_type)}>
              <option value="">Nothing specific</option>
              {REFERENCES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="font-body text-xs block">Name or number
            <input className="cms-input mt-1 w-full" value={form.reference_id} maxLength={120} onChange={(e) => set('reference_id', e.target.value)} placeholder="shop.example.com, INV-0042…" />
          </label>
        </div>
        <label className="font-body text-xs block">Details
          <textarea className="cms-input mt-1 w-full" rows={6} value={form.body} maxLength={5000} onChange={(e) => set('body', e.target.value)} placeholder="What happened, what you expected, and the steps to reproduce it." required />
        </label>
        <div>
          <label className="font-body text-xs block">Attachments (images or PDF, up to 5)
            <input type="file" className="mt-1 block" accept="image/*,application/pdf" disabled={uploading || files.length >= 5} onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          {files.length > 0 && <ul className="mt-1.5 list-none p-0 m-0 font-body text-xs">{files.map((f) => (
            <li key={f.url}>{f.name} <button type="button" className="underline ml-1" onClick={() => setFiles((x) => x.filter((y) => y.url !== f.url))}>Remove</button></li>
          ))}</ul>}
          {uploadError && <p role="alert" className="font-body text-xs text-[var(--cms-danger)] mt-1">{uploadError}</p>}
        </div>
        {create.error && <p role="alert" className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(create.error)}</p>}
      </form>
    </Drawer>
  )
}
