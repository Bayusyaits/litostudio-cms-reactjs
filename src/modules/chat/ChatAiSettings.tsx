// Settings of the AI assistant that answers visitors when nobody on the team does.
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Button, Drawer, FormField, TextAreaField, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { SelectField } from '@/components/molecules/SelectField'
import { chatService } from '@/services/chat.service'

const DELAYS = [30, 60, 120, 300].map((s) => ({ value: String(s), label: s < 60 ? `${s} seconds` : `${s / 60} minute${s > 60 ? 's' : ''}` }))

export function ChatAiSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['chat', 'ai'], queryFn: () => chatService.aiSettings(), enabled: open })
  const s = q.data
  const [enabled, setEnabled] = useState(false)
  const [delay, setDelay] = useState('60')
  const [notes, setNotes] = useState('')
  const [key, setKey] = useState('')
  useEffect(() => { if (s) { setEnabled(s.enabled); setDelay(String(s.delay_seconds)); setNotes(s.notes); setKey('') } }, [s])

  const save = useMutation({
    mutationFn: (extra: { api_key?: string | null } = {}) => chatService.saveAiSettings({ enabled, delay_seconds: Number(delay), notes, ...extra }),
    onSuccess: (data) => { qc.setQueryData(['chat', 'ai'], data); setKey(''); toast.show({ message: 'AI assistant saved.', variant: 'success' }) },
    onError: (e) => toast.show({ message: getErrorMessage(e), variant: 'error' }),
  })
  const left = s ? Math.max(0, s.trial_max - s.trial_used) : 0

  return (
    <Drawer open={open} onClose={onClose} title="AI assistant" subtitle="Answers visitors from your FAQs, products, services and notes when nobody on the team replies in time." closeIcon={<X size={16} />}
      footer={<Button skin="cms" size="sm" disabled={save.isPending || !s} onClick={() => save.mutate({ ...(key.trim() ? { api_key: key.trim() } : {}) })}>{save.isPending ? 'Saving…' : 'Save'}</Button>}>
      {!s ? <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p> : (
        <div className="space-y-4">
          <label className="flex items-center gap-2 font-body text-sm">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Reply with the AI assistant when the team has not answered
          </label>
          <SelectField label="Wait before the AI replies" value={delay} onChange={setDelay} options={DELAYS} />
          <TextAreaField label="Notes and SOP for the AI" rows={6} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)}
            hint="Opening hours, refund and shipping rules, anything customers often ask. Never put passwords or keys here. The AI only answers from this, your FAQs, products, services and content." />

          <section className="rounded-[10px] border border-[var(--lito-border)] p-3 space-y-2">
            <h3 className="font-body text-sm font-semibold">Anthropic API key</h3>
            {s.has_own_key
              ? <p className="font-body text-xs text-[var(--text-muted)]">Using your own key ending in {s.key_last4}. Answers are billed to your Anthropic account.</p>
              : <p className="font-body text-xs text-[var(--text-muted)]">{s.trial_available ? `Trial: ${left} of ${s.trial_max} free answers left on our key. After that, add your own key to keep the AI answering.` : 'Add your own key to turn the AI on.'}</p>}
            <FormField label={s.has_own_key ? 'Replace key' : 'Your key'} type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)}
              hint="Stored encrypted. It is checked with Anthropic when you save, and never shown again." />
            {s.has_own_key && <Button skin="cms" variant="ghost" size="sm" disabled={save.isPending} onClick={() => save.mutate({ api_key: null })}>Remove my key</Button>}
          </section>

          {!s.has_own_key && enabled && left <= 1 && (
            <p role="alert" className={`font-body text-xs ${left === 0 ? 'text-[#b3261e]' : 'text-[#9a6700]'}`}>
              {left === 0 ? 'The free AI answers are used up: visitors now get the "waiting" auto message instead.' : 'Only 1 free AI answer left.'} Add your own Anthropic key to keep the AI answering.
            </p>
          )}
          {s.last_error && <p role="alert" className="font-body text-xs text-[#b3261e]">Last problem: {s.last_error}</p>}
          <p className="font-body text-xs text-[var(--text-muted)]">Visitors see these messages labelled "AI assistant". The AI stops as soon as someone on the team replies, and hands over when it does not know.</p>
        </div>
      )}
    </Drawer>
  )
}
