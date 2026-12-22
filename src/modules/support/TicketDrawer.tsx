// One ticket: details, conversation and (for shopper tickets) the staff controls.
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Drawer, StatusBadge, TicketThread, mediaService, getErrorMessage, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import { X } from 'lucide-react'
import { supportService, type SupportChannel, type TicketAttachment, type TicketPriority, type TicketStatus } from '@/services/support.service'
import { humanize, waitingOn } from './format'

const STATUSES: TicketStatus[] = ['open', 'pending', 'resolved', 'closed']
const PRIORITIES: TicketPriority[] = ['low', 'medium', 'high', 'urgent']

export function TicketDrawer({ id, channel, onClose }: { id: string | null; channel: SupportChannel; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { activeSite } = useWebsiteStore()
  const staff = channel === 'storefront'
  const [notes, setNotes] = useState('')

  const detail = useQuery({ queryKey: ['support', 'thread', id], queryFn: () => supportService.get(id!), enabled: !!id })
  const ticket = detail.data?.ticket
  useEffect(() => { setNotes(ticket?.internal_notes ?? '') }, [ticket?.id, ticket?.internal_notes])

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['support', 'thread', id] })
    void qc.invalidateQueries({ queryKey: ['support', 'tickets'] })
    void qc.invalidateQueries({ queryKey: ['support', 'counts'] })
  }
  const reply = useMutation({ mutationFn: (v: { body: string; internal: boolean; attachments: TicketAttachment[] }) => supportService.reply(id!, v), onSuccess: refresh })
  const update = useMutation({
    mutationFn: (patch: Parameters<typeof supportService.update>[1]) => supportService.update(id!, patch),
    onSuccess: refresh, onError: (e) => toast.show({ message: getErrorMessage(e), variant: 'error' }),
  })
  const close = useMutation({ mutationFn: () => supportService.close(id!), onSuccess: refresh, onError: (e) => toast.show({ message: getErrorMessage(e), variant: 'error' }) })

  const upload = async (file: File): Promise<TicketAttachment> => {
    const m = await mediaService.upload(file, { folder: 'support', site_id: activeSite?.id, source_module: 'support' })
    if (!m.cdn_url) throw new Error('Upload failed. Try again.')
    return { url: m.cdn_url, name: file.name, size: file.size }
  }

  return (
    <Drawer open={!!id} onClose={onClose} closeIcon={<X className="w-4 h-4" />} title={ticket ? `${ticket.number} · ${ticket.subject}` : 'Ticket'}
      subtitle={ticket ? `${ticket.reporter_name ?? ticket.reporter_email ?? ''}${ticket.category_slug ? ` · ${humanize(ticket.category_slug)}` : ''}` : undefined}
      footer={<Button skin="cms" variant="ghost" onClick={onClose}>Close</Button>}>
      {detail.isError && <p role="alert" className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(detail.error)}</p>}
      {detail.isLoading && <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>}
      {ticket && detail.data && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge skin="cms" status={ticket.status} />
            <span className="font-body text-xs text-[var(--text-muted)]">{waitingOn(ticket, channel)}</span>
            {ticket.reference_id && <span className="font-body text-xs text-[var(--text-muted)]">· {humanize(ticket.reference_type)}: {ticket.reference_id}</span>}
          </div>

          {staff ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="font-body text-xs">Status
                <select className="cms-input mt-1 w-full" value={ticket.status} disabled={update.isPending} onChange={(e) => update.mutate({ status: e.target.value as TicketStatus })}>
                  {STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                </select>
              </label>
              <label className="font-body text-xs">Priority
                <select className="cms-input mt-1 w-full" value={ticket.priority} disabled={update.isPending} onChange={(e) => update.mutate({ priority: e.target.value as TicketPriority })}>
                  {PRIORITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                </select>
              </label>
            </div>
          ) : (
            ticket.status !== 'closed' && <Button skin="cms" variant="ghost" size="sm" disabled={close.isPending} onClick={() => close.mutate()}>Close this request</Button>
          )}

          <TicketThread skin="cms" messages={detail.data.messages} canReply={ticket.status !== 'closed'} readOnlyReason="This ticket is closed."
            allowInternal={staff} sending={reply.isPending} error={reply.error ? getErrorMessage(reply.error) : null}
            onSend={(v) => reply.mutateAsync(v)} onUpload={upload}
            labels={{ placeholder: staff ? 'Reply to the customer…' : 'Reply to Lito Studio…' }} />

          {staff && (
            <div>
              <label className="font-body text-xs" htmlFor="ticket-notes">Private notes (only your team sees these)</label>
              <textarea id="ticket-notes" className="cms-input mt-1 w-full" rows={3} value={notes} maxLength={10000} onChange={(e) => setNotes(e.target.value)} />
              <div className="mt-2 flex justify-end">
                <Button skin="cms" size="sm" variant="ghost" disabled={update.isPending || notes === (ticket.internal_notes ?? '')} onClick={() => update.mutate({ internal_notes: notes.trim() ? notes : null })}>Save notes</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  )
}
