// The three automatic notes visitors get (shop closed, first chat, waiting for the seller) and the opening hours that decide "closed".
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Button, Drawer, TextAreaField, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { chatService, type TemplateKey } from '@/services/chat.service'
import { OpeningHoursCard } from '@/components/molecules/OpeningHoursCard'

const FIELDS: Array<{ key: TemplateKey; label: string; hint: string }> = [
  { key: 'first_chat', label: 'First chat', hint: 'Sent once when a visitor starts a new chat.' },
  { key: 'closed', label: 'Shop closed', hint: 'Sent outside your opening hours and on holidays (at most every 6 hours per chat).' },
  { key: 'waiting', label: 'Waiting for the seller', hint: 'Sent when a visitor has waited 3 minutes with no reply, while you are open.' },
]

export function ChatTemplates({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const tq = useQuery({ queryKey: ['chat', 'templates'], queryFn: () => chatService.templates(), enabled: open })
  const [text, setText] = useState<Record<TemplateKey, string>>({ closed: '', first_chat: '', waiting: '' })
  useEffect(() => { if (tq.data) setText({ closed: tq.data.closed.own ?? '', first_chat: tq.data.first_chat.own ?? '', waiting: tq.data.waiting.own ?? '' }) }, [tq.data])

  const save = useMutation({
    mutationFn: () => chatService.saveTemplates(text),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['chat'] }); toast.show({ message: 'Auto messages saved.', variant: 'success' }) },
    onError: (e) => toast.show({ message: getErrorMessage(e), variant: 'error' }),
  })

  return (
    <Drawer open={open} onClose={onClose} title="Auto messages" subtitle="Words your visitors see automatically. Leave a box empty to use the platform default." closeIcon={<X className="w-4 h-4" aria-hidden />}
      footer={<Button skin="cms" size="sm" disabled={save.isPending || !tq.data} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</Button>}>
      {!tq.data ? <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p> : (
        <div className="space-y-4">
          {FIELDS.map((f) => (
            <TextAreaField key={f.key} label={f.label} rows={3} maxLength={500} value={text[f.key]} onChange={(e) => setText({ ...text, [f.key]: e.target.value })}
              placeholder={tq.data[f.key].default ?? 'Hello, thank you for contacting us.'} hint={f.hint} />
          ))}
          <OpeningHoursCard />
        </div>
      )}
    </Drawer>
  )
}
