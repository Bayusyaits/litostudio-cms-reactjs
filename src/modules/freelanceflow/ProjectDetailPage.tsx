import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Select, formatDateTime, getErrorMessage, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import { freelanceflowService, type TaskStatus } from '@/services/freelanceflow.service'
import { customerUrl, label, money } from './format'

const TASK_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'waiting', 'review', 'revision', 'done', 'cancelled']
const TASK_OPTIONS = TASK_STATUSES.map((s) => ({ value: s, label: label(s) }))

export default function ProjectDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const qc = useQueryClient()
  const toast = useToast()
  const { activeSite } = useWebsiteStore()
  const [note, setNote] = useState('')
  const [noteVisible, setNoteVisible] = useState(false)
  const [taskTitle, setTaskTitle] = useState('')
  const [dKey, setDKey] = useState('')
  const [dUrl, setDUrl] = useState('')
  const [dNotes, setDNotes] = useState('')
  const [dPreview, setDPreview] = useState(false)
  const key = ['ff-project', id]

  const { data, isLoading, error } = useQuery({ queryKey: key, queryFn: () => freelanceflowService.getProject(id), enabled: !!id })
  const refresh = () => void qc.invalidateQueries({ queryKey: key })
  const fail = (err: unknown) => toast.show({ message: getErrorMessage(err), variant: 'error' })

  const addNote = useMutation({
    mutationFn: () => freelanceflowService.addNote(id, note.trim(), noteVisible),
    onSuccess: () => { setNote(''); refresh() }, onError: fail,
  })
  const addTask = useMutation({
    mutationFn: () => freelanceflowService.addTask(id, { title: taskTitle.trim() }),
    onSuccess: () => { setTaskTitle(''); refresh() }, onError: fail,
  })
  const submitFile = useMutation({
    mutationFn: () => freelanceflowService.submitDeliverable(id, { key: dKey.trim(), file_url: dUrl.trim(), notes: dNotes.trim() || undefined, preview: dPreview }),
    onSuccess: () => { setDKey(''); setDUrl(''); setDNotes(''); setDPreview(false); refresh() }, onError: fail,
  })
  const setStatus = useMutation({
    mutationFn: (v: { id: string; status: TaskStatus }) => freelanceflowService.updateTask(v.id, { status: v.status }),
    onSuccess: refresh, onError: fail,
  })

  if (isLoading) return <div className="p-6 font-body text-sm text-[var(--text-muted)]">Loading…</div>
  if (error || !data) return <div className="p-6 font-body text-sm text-[var(--s-danger)]">{error ? getErrorMessage(error) : 'Project not found'}</div>

  const { project, checkpoints, events, tasks, deliverables, customer_path } = data
  const copyLink = async () => {
    const url = customerUrl(activeSite?.domain, customer_path)
    if (!url) { toast.show({ message: 'This website has no domain yet, so there is no customer link.', variant: 'info' }); return }
    try { await navigator.clipboard.writeText(url); toast.show({ message: 'Customer link copied', variant: 'success' }) }
    catch { toast.show({ message: url, variant: 'info' }) }
  }

  return (
    <div className="p-6 space-y-6 overflow-y-auto">
      <div>
        <Link to="/freelanceflow" className="font-body text-xs text-[var(--text-muted)]">← FreelanceFlow</Link>
        <div className="flex items-start justify-between mt-1">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">{project.name}</h1>
            <p className="font-body text-sm text-[var(--text-muted)]">{project.customer_name} · {label(project.status)}</p>
          </div>
          <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" onClick={() => void copyLink()}>Copy customer link</button>
        </div>
      </div>

      <section className="cms-card p-4 space-y-2">
        <h2 className="font-display text-base font-semibold">Milestones</h2>
        {checkpoints.map((c) => (
          <div key={c.id} className="flex items-center justify-between font-body text-sm">
            <span>{c.position + 1}. {c.label}</span>
            <span className="text-[var(--text-muted)]">{c.amount != null ? money(c.amount) : ''} · {label(c.status)}</span>
          </div>
        ))}
      </section>

      <section className="cms-card p-4 space-y-3">
        <h2 className="font-display text-base font-semibold">Deliverables</h2>
        {deliverables.length === 0 && <p className="font-body text-sm text-[var(--text-muted)]">Nothing submitted yet. Work can be submitted once the first milestone is paid.</p>}
        {deliverables.map((d) => (
          <div key={d.id} className="font-body text-sm">
            <a href={d.file_url} target="_blank" rel="noreferrer noopener" className="underline">{d.key} v{d.version}</a>
            <span className="text-xs text-[var(--text-muted)]"> · {label(d.status)}{d.preview ? ' · preview' : ''}</span>
            {d.review_note && <p className="text-xs text-[var(--text-muted)]">Client: {d.review_note}</p>}
          </div>
        ))}
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (dKey.trim() && /^https:\/\//.test(dUrl.trim())) submitFile.mutate() }}>
          <div className="flex gap-2">
            <input className="cms-input w-40" placeholder="Name, e.g. Logo" aria-label="Deliverable name" value={dKey} onChange={(e) => setDKey(e.target.value)} />
            <input className="cms-input flex-1" type="url" placeholder="https:// link to the file" aria-label="File link" value={dUrl} onChange={(e) => setDUrl(e.target.value)} />
          </div>
          <input className="cms-input" placeholder="Notes for the client (optional)" aria-label="Deliverable notes" value={dNotes} onChange={(e) => setDNotes(e.target.value)} />
          <div className="flex items-center justify-between">
            <label className="font-body text-xs flex items-center gap-2"><input type="checkbox" checked={dPreview} onChange={(e) => setDPreview(e.target.checked)} /> Preview (client can open before paying)</label>
            <button type="submit" className="cms-btn cms-btn-primary cms-btn-sm" disabled={!dKey.trim() || !/^https:\/\//.test(dUrl.trim()) || submitFile.isPending}>Submit new version</button>
          </div>
        </form>
      </section>

      <section className="cms-card p-4 space-y-3">
        <h2 className="font-display text-base font-semibold">Tasks</h2>
        {tasks.length === 0 && <p className="font-body text-sm text-[var(--text-muted)]">No tasks yet.</p>}
        {tasks.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-3">
            <span className="font-body text-sm">{t.title}</span>
            <div className="w-44">
              <Select aria-label={`Status of ${t.title}`} value={t.status} options={TASK_OPTIONS} onChange={(v) => setStatus.mutate({ id: t.id, status: v as TaskStatus })} />
            </div>
          </div>
        ))}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (taskTitle.trim()) addTask.mutate() }}>
          <input className="cms-input flex-1" placeholder="New task" aria-label="New task title" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
          <button type="submit" className="cms-btn cms-btn-primary cms-btn-sm" disabled={!taskTitle.trim() || addTask.isPending}>Add</button>
        </form>
      </section>

      <section className="cms-card p-4 space-y-3">
        <h2 className="font-display text-base font-semibold">Timeline</h2>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate() }}>
          <textarea className="cms-input" rows={2} placeholder="Add a note" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex items-center justify-between">
            <label className="font-body text-xs flex items-center gap-2"><input type="checkbox" checked={noteVisible} onChange={(e) => setNoteVisible(e.target.checked)} /> Visible to the client</label>
            <button type="submit" className="cms-btn cms-btn-primary cms-btn-sm" disabled={!note.trim() || addNote.isPending}>Post</button>
          </div>
        </form>
        {[...events].reverse().map((e) => (
          <div key={e.id} className="font-body text-sm">
            <span>{e.message ?? label(e.type)}</span>
            <span className="text-xs text-[var(--text-muted)]"> · {formatDateTime(e.created_at)} · {e.visibility === 'customer' ? 'client sees' : 'internal'}</span>
          </div>
        ))}
      </section>
    </div>
  )
}
