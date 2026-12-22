// Live chat inbox: visitors of your websites (signed in or guests) writing to you. New messages arrive through
// useRealtime (chat.message), which refreshes these queries; the thread also refreshes every 15 s as a safety net.
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageCircle, Send } from 'lucide-react'
import { Button, getErrorMessage } from '@litostudio/ui-cms'
import { formatRelative } from '@/lib/utils'
import { chatService, visitorLabel, type ChatStatus, type Conversation } from '@/services/chat.service'

const TABS: { key: ChatStatus; label: string }[] = [{ key: 'open', label: 'Open' }, { key: 'closed', label: 'Closed' }]

export default function ChatPage() {
  const qc = useQueryClient()
  const [status, setStatus] = useState<ChatStatus>('open')
  const [selected, setSelected] = useState<Conversation | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const list = useQuery({ queryKey: ['chat', 'list', status], queryFn: () => chatService.list(status), staleTime: 10_000 })
  const rows = list.data?.rows ?? []
  // Keep the open thread's header (status, unread) in step with the list.
  const current = selected ? rows.find((c) => c.id === selected.id) ?? selected : null

  const thread = useQuery({
    queryKey: ['chat', 'thread', current?.id], enabled: !!current,
    queryFn: () => chatService.messages(current!.id), refetchInterval: 15_000,
  })
  const messages = thread.data ?? []
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length, current?.id])
  // Reading a thread marks it read on the server; show the list without the badge too.
  useEffect(() => { if (thread.isSuccess) void qc.invalidateQueries({ queryKey: ['chat', 'list'] }) }, [thread.isSuccess, thread.dataUpdatedAt, qc])

  const send = useMutation({
    mutationFn: (body: string) => chatService.send(current!.id, body),
    onSuccess: () => { setDraft(''); setError(''); void qc.invalidateQueries({ queryKey: ['chat'] }) },
    onError: (e) => setError(getErrorMessage(e)),
  })
  const toggle = useMutation({
    mutationFn: (next: ChatStatus) => chatService.setStatus(current!.id, next),
    onSuccess: (_d, next) => { setSelected(null); setStatus(next === 'closed' ? 'open' : 'closed'); void qc.invalidateQueries({ queryKey: ['chat'] }) },
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <div className="p-6">
      <div className="mb-4">
        <h1 className="font-display text-2xl">Live chat</h1>
        <p className="font-body text-sm text-[var(--text-muted)]">Visitors of your website, signed in or not, writing to you. New messages appear here by themselves.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[320px_1fr] min-h-[540px]">
        <aside className="border border-[var(--lito-border)] rounded-[10px] overflow-hidden flex flex-col">
          <div className="flex gap-1 p-2 border-b border-[var(--lito-border)]" role="group" aria-label="Chat status">
            {TABS.map((t) => (
              <button key={t.key} type="button" aria-pressed={status === t.key} onClick={() => { setStatus(t.key); setSelected(null) }}
                className={`px-3 py-1 rounded-[6px] font-body text-xs ${status === t.key ? 'bg-[var(--lito-teal,#0f766e)] text-white' : 'text-[var(--text-secondary)]'}`}>{t.label}</button>
            ))}
          </div>
          <ul className="flex-1 overflow-y-auto">
            {list.isLoading && <li className="p-4 font-body text-sm text-[var(--text-muted)]">Loading…</li>}
            {!list.isLoading && !rows.length && <li className="p-4 font-body text-sm text-[var(--text-muted)]">No {status} chats yet.</li>}
            {rows.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setSelected(c)} aria-current={current?.id === c.id}
                  className={`w-full text-left px-3 py-2.5 border-b border-[var(--lito-border)] ${current?.id === c.id ? 'bg-[var(--cms-surface-2)]' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-sm font-medium truncate">{visitorLabel(c)}</span>
                    {c.unread_staff > 0 && <span className="font-body text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--lito-teal,#0f766e)] text-white">{c.unread_staff}</span>}
                  </div>
                  <p className="font-body text-xs text-[var(--text-muted)] truncate">{c.last_message_preview}</p>
                  <p className="font-body text-[10px] text-[var(--text-muted)]">{c.customer_id ? 'Signed in' : 'Guest'} · {formatRelative(c.last_message_at)}</p>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="border border-[var(--lito-border)] rounded-[10px] flex flex-col overflow-hidden">
          {!current ? (
            <div className="flex-1 grid place-items-center text-center p-8 font-body text-sm text-[var(--text-muted)]">
              <div><MessageCircle className="w-8 h-8 mx-auto mb-2 opacity-50" aria-hidden />Choose a chat to read and answer it.</div>
            </div>
          ) : (
            <>
              <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--lito-border)]">
                <div className="min-w-0">
                  <p className="font-body text-sm font-semibold truncate">{visitorLabel(current)}</p>
                  <p className="font-body text-xs text-[var(--text-muted)] truncate">{current.customer_id ? 'Signed-in customer' : 'Guest'}{current.visitor_email ? ` · ${current.visitor_email}` : ''}</p>
                </div>
                <Button skin="cms" variant="secondary" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(current.status === 'open' ? 'closed' : 'open')}>
                  {current.status === 'open' ? 'Close chat' : 'Reopen'}
                </Button>
              </header>
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 max-h-[420px]" aria-live="polite">
                {messages.map((m) => (
                  <div key={m.id} className={`max-w-[80%] px-3 py-2 rounded-[10px] font-body text-sm whitespace-pre-wrap break-words ${m.sender === 'staff' ? 'self-end bg-[var(--lito-teal,#0f766e)] text-white' : 'self-start bg-[var(--cms-surface-2)]'}`}>
                    {m.body}
                    <time className="block text-[10px] opacity-70 mt-0.5">{formatRelative(m.created_at)}</time>
                  </div>
                ))}
                <div ref={end} />
              </div>
              {current.status === 'open' ? (
                <form className="flex gap-2 p-3 border-t border-[var(--lito-border)]" onSubmit={(e) => { e.preventDefault(); if (draft.trim() && !send.isPending) send.mutate(draft.trim()) }}>
                  <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Write a reply" aria-label="Reply"
                    className="flex-1 px-3 py-2 border border-[var(--lito-border)] rounded-[6px] font-body text-sm bg-[var(--cms-surface-2)] text-[var(--cms-field-text)] outline-none" />
                  <Button skin="cms" type="submit" disabled={!draft.trim() || send.isPending}><Send className="w-3.5 h-3.5 mr-1.5" aria-hidden />Send</Button>
                </form>
              ) : <p className="p-3 border-t border-[var(--lito-border)] font-body text-xs text-[var(--text-muted)]">This chat is closed. Reopen it to reply.</p>}
              {error && <p role="alert" className="px-4 pb-3 font-body text-xs text-[var(--s-danger,#dc2626)]">{error}</p>}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
