// "Draft with AI" for content editors. The owner talks to the assistant, it proposes a draft in the form's own fields,
// and nothing is filled in until the owner presses "Use this draft". Shown only when the AI Assistant is part of the plan.
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Sparkles, Send, X } from 'lucide-react'
import { Button, Modal, getErrorMessage, useOrgStore, useToast } from '@litostudio/ui-cms'
import { aiBuddyService } from '@/services/aiBuddy.service'
import { aiDraftService, type Draft, type DraftTurn } from '@/services/aiDraft.service'

const LABELS: Record<string, string> = { title: 'Title', excerpt: 'Excerpt', body: 'Content', tags: 'Tags', metaTitle: 'SEO title', metaDesc: 'SEO description', price: 'Price', material: 'Material', color: 'Color', duration: 'Duration' }
const plain = (html: string) => html.replace(/<\/(p|h2|h3|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{2,}/g, '\n').trim()

function Preview({ draft }: { draft: Draft }) {
  return (
    <dl className="m-0 mt-2 space-y-2 rounded-md border border-[var(--lito-border)] bg-[var(--lito-cream-alt)] p-3">
      {Object.entries(draft).map(([k, v]) => (
        <div key={k}>
          <dt className="font-body text-[11px] uppercase tracking-wide text-[var(--text-muted)]">{LABELS[k] ?? k}</dt>
          <dd className="m-0 font-body text-sm text-[var(--text-primary)] whitespace-pre-line break-words">
            {k === 'body' ? plain(String(v)).slice(0, 600) + (String(v).length > 600 ? '…' : '') : Array.isArray(v) ? v.join(', ') : String(v)}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function AiDraftPanel({ module, label, current, onApply }: { module: string; label: string; current: Record<string, string>; onApply: (draft: Draft) => void }) {
  const toast = useToast()
  const orgId = useOrgStore((s) => s.org?.id)
  const status = useQuery({ queryKey: ['ai-buddy', orgId], queryFn: () => aiBuddyService.status(orgId!), enabled: !!orgId, staleTime: 10 * 60_000, refetchOnWindowFocus: false })
  const available = !!status.data?.active
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [turns, setTurns] = useState<(DraftTurn & { draft?: Draft | null })[]>([])

  const ask = useMutation({
    mutationFn: (messages: DraftTurn[]) => aiDraftService.draft(orgId!, { module, locale: 'id', messages, current }),
    onSuccess: (a) => setTurns((t) => [...t, { role: 'assistant', content: a.reply, draft: a.draft }]),
    onError: (e) => toast.show({ message: 'The assistant could not answer', description: getErrorMessage(e), variant: 'error' }),
  })
  if (!available || !orgId) return null

  const send = () => {
    const content = text.trim()
    if (!content || ask.isPending) return
    const next = [...turns, { role: 'user' as const, content }]
    setTurns(next); setText('')
    ask.mutate(next.slice(-10).map(({ role, content: c }) => ({ role, content: c })))
  }
  const use = (draft: Draft) => {
    onApply(draft)
    setOpen(false)
    toast.show({ message: 'Draft filled in', description: 'Read it through and edit it before you save.', variant: 'success' })
  }

  return (
    <>
      <Button skin="cms" variant="secondary" leftIcon={<Sparkles className="w-4 h-4" />} onClick={() => setOpen(true)}>Draft with AI</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Draft a ${label.toLowerCase()} with AI`} subtitle="Tell the assistant what you want. It uses your business details and will ask for what it does not know." width={560} closeIcon={<X size={16} />}
        footer={
          <div className="flex w-full gap-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={4000} aria-label="Message to the assistant"
              placeholder={`e.g. Write a ${label.toLowerCase()} about our new batik tote bag, hand-dyed, 3 colours`}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
              className="cms-input flex-1 resize-none" />
            <Button skin="cms" loading={ask.isPending} disabled={!text.trim()} onClick={send} leftIcon={<Send className="w-4 h-4" />}>Send</Button>
          </div>
        }>
        <div className="space-y-3 max-h-[52vh] overflow-y-auto" aria-live="polite">
          {turns.length === 0 && <p className="font-body text-sm text-[var(--text-muted)] m-0">The draft follows this form's fields and limits. You approve it before anything is filled in.</p>}
          {turns.map((t, i) => (
            <div key={i} className={t.role === 'user' ? 'ml-8 rounded-md bg-[var(--lito-cream-alt)] p-3' : 'mr-8 rounded-md border border-[var(--lito-border)] p-3'}>
              <p className="m-0 font-body text-sm text-[var(--text-primary)] whitespace-pre-line">{t.content}</p>
              {t.draft && (
                <>
                  <Preview draft={t.draft} />
                  <div className="mt-2 flex gap-2">
                    <Button skin="cms" size="sm" onClick={() => use(t.draft!)}>Use this draft</Button>
                    <span className="self-center font-body text-xs text-[var(--text-muted)]">or reply to change it</span>
                  </div>
                </>
              )}
            </div>
          ))}
          {ask.isPending && <p className="m-0 font-body text-sm text-[var(--text-muted)]">Writing…</p>}
        </div>
      </Modal>
    </>
  )
}
