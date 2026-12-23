// Live chat inbox: visitors of your websites (signed in or guests) writing to you. New messages arrive through
// useRealtime (chat.message), which refreshes these queries; the thread also refreshes every 15 s as a safety net.
import { Fragment, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bot, MessageCircle, MessageSquareText, Plus, Send, Ticket } from 'lucide-react'
import { Button, formatDateTime, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { formatRelative } from '@/lib/utils'
import { chatService, looksLikeUrl, urlProblem, visitorLabel, type ChatStatus, type Conversation, type Outgoing, type AttachPick } from '@/services/chat.service'
import { ChatBubble } from './ChatBubble'
import { ChatAiSettings } from './ChatAiSettings'
import { ChatTemplates } from './ChatTemplates'
import { PresenceDot, PresenceLegend, PRESENCE, CsBadge, useStaffPresence } from './ChatPresence'

const TABS: { key: ChatStatus; label: string }[] = [{ key: 'open', label: 'Open' }, { key: 'closed', label: 'Closed' }]

export default function ChatPage() {
  const qc = useQueryClient()
  useStaffPresence()
  const [aiOpen, setAiOpen] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const [status, setStatus] = useState<ChatStatus>('open')
  const [selected, setSelected] = useState<Conversation | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [panel, setPanel] = useState(false)
  const [query, setQuery] = useState('') // what is typed in the attach box: an address or a name
  const [debounced, setDebounced] = useState('')
  const end = useRef<HTMLDivElement>(null)

  const list = useQuery({ queryKey: ['chat', 'list', status], queryFn: () => chatService.list(status), staleTime: 10_000, refetchInterval: 20_000 })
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

  const toast = useToast()
  const send = useMutation({
    mutationFn: (m: Outgoing) => chatService.send(current!.id, m),
    onSuccess: () => { setDraft(''); setQuery(''); setPanel(false); setError(''); void qc.invalidateQueries({ queryKey: ['chat'] }) },
    // A refused message (offensive words, or a suspended account) also pops up, so it is not missed.
    onError: (e) => { const message = getErrorMessage(e); setError(message); toast.show({ message, variant: 'error' }); void qc.invalidateQueries({ queryKey: ['chat'] }) },
  })
  // One box for everything: an address is recognised and checked, a name searches. Typing waits a moment before asking.
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), looksLikeUrl(query) ? 500 : 300)
    return () => clearTimeout(t)
  }, [query])
  const typoProblem = debounced ? urlProblem(debounced) : ''
  const found = useQuery({
    queryKey: ['chat', 'resolve', current?.id, debounced], enabled: !!current && panel && !!debounced && !typoProblem,
    queryFn: () => chatService.resolve(current!.id, debounced), staleTime: 30_000, retry: false,
  })
  const pick = (p: AttachPick) => { if (!send.isPending) send.mutate(['image', 'video', 'pdf'].includes(p.kind) ? { link: p.ref.link } : { [p.kind]: p.ref }) }
  const results = found.data?.results ?? []
  const problem = typoProblem || (found.isError ? getErrorMessage(found.error) : '')
  const togglePanel = () => { setPanel(!panel); setQuery(''); setDebounced(''); setError('') }

  const makeTicket = useMutation({
    mutationFn: () => chatService.createTicket(current!.id),
    onSuccess: () => { setError(''); void qc.invalidateQueries({ queryKey: ['chat'] }); void qc.invalidateQueries({ queryKey: ['support'] }) },
    onError: (e) => setError(getErrorMessage(e)),
  })
  const toggle = useMutation({
    mutationFn: (next: ChatStatus) => chatService.setStatus(current!.id, next),
    onSuccess: (_d, next) => { setSelected(null); setStatus(next === 'closed' ? 'open' : 'closed'); void qc.invalidateQueries({ queryKey: ['chat'] }) },
    onError: (e) => setError(getErrorMessage(e)),
  })

  return (
    <div className="p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Live chat</h1>
          <p className="font-body text-sm text-[var(--text-muted)]">Visitors of your website, signed in or not, writing to you. New messages appear here by themselves.</p>
        </div>
        <div className="flex gap-2">
          <Button skin="cms" variant="ghost" size="sm" onClick={() => setTplOpen(true)}><MessageSquareText className="w-4 h-4 mr-1.5" aria-hidden />Templates</Button>
          <Button skin="cms" variant="ghost" size="sm" onClick={() => setAiOpen(true)}><Bot className="w-4 h-4 mr-1.5" aria-hidden />AI</Button>
        </div>
      </div>
      <ChatAiSettings open={aiOpen} onClose={() => setAiOpen(false)} />
      <ChatTemplates open={tplOpen} onClose={() => setTplOpen(false)} />
      <div className="grid gap-4 md:grid-cols-[320px_1fr] min-h-[540px]">
        <aside className="border border-[var(--lito-border)] rounded-[10px] overflow-hidden flex flex-col">
          <div className="flex gap-1 p-2 border-b border-[var(--lito-border)]" role="group" aria-label="Chat status">
            {TABS.map((t) => (
              <button key={t.key} type="button" aria-pressed={status === t.key} onClick={() => { setStatus(t.key); setSelected(null) }}
                className={`px-3 py-1 rounded-[6px] font-body text-xs ${status === t.key ? 'bg-[var(--lito-teal,#0f766e)] text-white' : 'text-[var(--text-secondary)]'}`}>{t.label}</button>
            ))}
          </div>
          <PresenceLegend />
          <ul className="flex-1 overflow-y-auto">
            {list.isLoading && <li className="p-4 font-body text-sm text-[var(--text-muted)]">Loading…</li>}
            {!list.isLoading && !rows.length && <li className="p-4 font-body text-sm text-[var(--text-muted)]">No {status} chats yet.</li>}
            {rows.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setSelected(c)} aria-current={current?.id === c.id}
                  className={`w-full text-left px-3 py-2.5 border-b border-[var(--lito-border)] border-l-4 ${c.wants_human ? 'border-l-[#7c3aed]' : 'border-l-transparent'} ${current?.id === c.id ? 'bg-[var(--cms-surface-2)]' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-body text-sm font-medium truncate flex items-center gap-1.5"><PresenceDot presence={c.presence} />{visitorLabel(c)}</span>
                    {c.suspended && <span title="Suspended for negative language. Only a super admin can unlock." className="font-body text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] text-white shrink-0" style={{ background: '#b91c1c' }}>Suspended</span>}
                    {c.cs_code && <CsBadge code={c.cs_code} />}
                    {c.unread_staff > 0 && <span className="font-body text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--lito-teal,#0f766e)] text-white">{c.unread_staff}</span>}
                  </div>
                  <p className="font-body text-xs text-[var(--text-muted)] truncate">{c.last_message_preview}</p>
                  <p className="font-body text-[10px] text-[var(--text-muted)]">{c.customer_id ? 'Signed in' : 'Guest'} · {formatRelative(c.last_message_at)}{c.ticket_number ? ` · ${c.ticket_number}` : ''}</p>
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
                  <p className="font-body text-xs text-[var(--text-muted)] truncate"><PresenceDot presence={current.presence} />{' '}{PRESENCE[current.presence].label} · {current.customer_id ? 'Signed-in customer' : 'Guest'}{current.visitor_email ? ` · ${current.visitor_email}` : ''}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                {current.ticket_number
                  ? <span className="font-body text-xs px-2 py-1 rounded-[6px] bg-[var(--cms-surface-2)]"><Ticket className="w-3 h-3 inline mr-1" aria-hidden />{current.ticket_number}</span>
                  : <Button skin="cms" variant="ghost" size="sm" disabled={makeTicket.isPending} onClick={() => makeTicket.mutate()}><Ticket className="w-3.5 h-3.5 mr-1.5" aria-hidden />{makeTicket.isPending ? 'Creating…' : 'Create ticket'}</Button>}
                <Button skin="cms" variant="secondary" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(current.status === 'open' ? 'closed' : 'open')}>
                  {current.status === 'open' ? 'Close chat' : 'Reopen'}
                </Button>
                </div>
              </header>
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2 max-h-[420px]" aria-live="polite">
                {messages.map((m, i) => {
                  // A heading above the first message of each day, like WhatsApp; each bubble shows only the time.
                  const day = formatDateTime(m.created_at).split(',')[0]
                  const heading = i === 0 || formatDateTime(messages[i - 1]!.created_at).split(',')[0] !== day
                  return (
                    <Fragment key={m.id}>
                      {heading && <p className="self-center my-1 px-2.5 py-0.5 rounded-full bg-black/10 text-[11px] font-semibold">{day}</p>}
                      <ChatBubble m={m} />
                    </Fragment>
                  )
                })}
                <div ref={end} />
              </div>
              {current.status === 'open' ? (
                <div className="border-t border-[var(--lito-border)]">
                  {panel && (
                    <div className="px-3 pt-3 grid gap-2 max-h-56 overflow-y-auto">
                      <input value={query} onChange={(e) => setQuery(e.target.value)} autoFocus maxLength={2000} aria-label="Paste a link or search" placeholder="Paste a link, or search products, services and orders"
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (results[0]) pick(results[0]) } }}
                        className="px-3 py-2 border border-[var(--lito-border)] rounded-[6px] font-body text-sm bg-[var(--cms-surface-2)] text-[var(--cms-field-text)] outline-none" />
                      {found.isFetching && <p className="font-body text-xs text-[var(--text-muted)]">Checking…</p>}
                      {!found.isFetching && !problem && debounced && found.isSuccess && !results.length && <p className="font-body text-xs text-[var(--text-muted)]">Nothing found. Try another name or paste a link.</p>}
                      {problem && <p role="alert" className="font-body text-xs text-[var(--s-danger,#dc2626)]">{problem}</p>}
                      {results.map((r, i) => (
                        <button key={i} type="button" disabled={send.isPending} onClick={() => pick(r)} className="flex items-center gap-2 text-left p-1.5 rounded-[6px] border border-[var(--lito-border)] font-body text-sm">
                          {(r.attachment.image || (r.kind === 'image' && r.attachment.url))
                            ? <img src={r.attachment.image ?? r.attachment.url} alt="" referrerPolicy="no-referrer" className="w-9 h-9 rounded-[6px] object-cover" />
                            : <span className="w-9 h-9 rounded-[6px] bg-[var(--cms-surface-2)] grid place-items-center text-xs font-bold" aria-hidden>{r.kind === 'pdf' ? 'PDF' : '#'}</span>}
                          <span className="min-w-0">
                            <strong className="block truncate text-[13px]">{r.kind === 'order' ? `Order ${r.attachment.number}` : r.kind === 'ticket' ? `Ticket ${r.attachment.number}` : r.attachment.name}</strong>
                            <small className="text-[11px] text-[var(--text-muted)] capitalize">{r.kind}{r.kind === 'order' && r.attachment.status ? ` · ${r.attachment.status.replace(/_/g, ' ')}` : ''}{r.kind === 'ticket' && r.attachment.subject ? ` · ${r.attachment.subject}` : ''}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <form className="flex gap-2 p-3" onSubmit={(e) => { e.preventDefault(); if (draft.trim() && !send.isPending) send.mutate({ body: draft.trim() }) }}>
                    <button type="button" aria-pressed={panel} aria-label="Attach a link, product, service, order or ticket" title="Attach a link, product, service, order or ticket" onClick={togglePanel}
                      className={`w-9 h-9 grid place-items-center rounded-[6px] ${panel ? 'bg-[var(--cms-surface-2)]' : ''}`}><Plus className="w-4 h-4" aria-hidden /></button>
                    <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Write a reply" aria-label="Reply"
                      className="flex-1 px-3 py-2 border border-[var(--lito-border)] rounded-[6px] font-body text-sm bg-[var(--cms-surface-2)] text-[var(--cms-field-text)] outline-none" />
                    <Button skin="cms" type="submit" disabled={!draft.trim() || send.isPending}><Send className="w-3.5 h-3.5 mr-1.5" aria-hidden />Send</Button>
                  </form>
                </div>
              ) : <p className="p-3 border-t border-[var(--lito-border)] font-body text-xs text-[var(--text-muted)]">This chat is closed. Reopen it to reply.</p>}
              {error && <p role="alert" className="px-4 pb-3 font-body text-xs text-[var(--s-danger,#dc2626)]">{error}</p>}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
