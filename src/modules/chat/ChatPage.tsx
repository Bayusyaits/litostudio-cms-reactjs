// Live chat inbox: visitors of your websites (signed in or guests) writing to you. New messages arrive through
// useRealtime (chat.message), which refreshes these queries; the thread also refreshes every 15 s as a safety net.
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Briefcase, Check, Link2, MessageCircle, Package, ReceiptText, Send, Ticket } from 'lucide-react'
import { Button, getErrorMessage } from '@litostudio/ui-cms'
import { formatRelative } from '@/lib/utils'
import { chatService, urlProblem, visitorLabel, type ChatStatus, type Conversation, type Outgoing } from '@/services/chat.service'
import { ChatBubble } from './ChatBubble'

const TABS: { key: ChatStatus; label: string }[] = [{ key: 'open', label: 'Open' }, { key: 'closed', label: 'Closed' }]

export default function ChatPage() {
  const qc = useQueryClient()
  const [status, setStatus] = useState<ChatStatus>('open')
  const [selected, setSelected] = useState<Conversation | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [panel, setPanel] = useState<'' | 'link' | 'product' | 'service' | 'order'>('')
  const [linkDraft, setLinkDraft] = useState('')
  const [productLink, setProductLink] = useState('') // the pasted site link of whichever of product, service or order is open
  const [search, setSearch] = useState('')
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
    mutationFn: (m: Outgoing) => chatService.send(current!.id, m),
    onSuccess: () => { setDraft(''); setLinkDraft(''); setProductLink(''); setPanel(''); setError(''); void qc.invalidateQueries({ queryKey: ['chat'] }) },
    onError: (e) => setError(getErrorMessage(e)),
  })
  const products = useQuery({
    queryKey: ['chat', 'products', current?.id, search], enabled: !!current && ['product', 'service', 'order'].includes(panel),
    queryFn: () => chatService.products(current!.id, search.trim()), staleTime: 30_000,
  })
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

  // One check for every pasted address, so a typo is explained here instead of failing on the server.
  const submitLink = (kind: 'file' | 'product' | 'service' | 'order', value: string) => {
    const link = value.trim()
    const problem = link ? urlProblem(link, kind === 'file' ? 'file' : 'site') : ''
    if (problem) { setError(problem); return }
    if (link && !send.isPending) send.mutate(kind === 'file' ? { link } : { [kind]: { link } })
  }
  const openPanel = (p: typeof panel) => { setPanel(panel === p ? '' : p); setError(''); setProductLink('') }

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
                  <p className="font-body text-xs text-[var(--text-muted)] truncate">{current.customer_id ? 'Signed-in customer' : 'Guest'}{current.visitor_email ? ` · ${current.visitor_email}` : ''}</p>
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
                {messages.map((m) => <ChatBubble key={m.id} m={m} />)}
                <div ref={end} />
              </div>
              {current.status === 'open' ? (
                <div className="border-t border-[var(--lito-border)]">
                  {panel === 'link' && (
                    <form className="flex gap-2 px-3 pt-3" onSubmit={(e) => { e.preventDefault(); submitLink('file', linkDraft) }}>
                      <input value={linkDraft} onChange={(e) => setLinkDraft(e.target.value)} type="url" inputMode="url" maxLength={2000} aria-label="Link to a picture, video or PDF" placeholder="https:// link to a picture, video or PDF"
                        className="flex-1 px-3 py-2 border border-[var(--lito-border)] rounded-[6px] font-body text-sm bg-[var(--cms-surface-2)] text-[var(--cms-field-text)] outline-none" />
                      <button type="submit" disabled={!linkDraft.trim() || send.isPending} aria-label="Add this file" title="Add this file" className="w-9 h-9 grid place-items-center rounded-[6px] border border-[var(--lito-border)] disabled:opacity-40"><Check className="w-4 h-4" aria-hidden /></button>
                    </form>
                  )}
                  {(panel === 'product' || panel === 'service' || panel === 'order') && (
                    <div className="px-3 pt-3 grid gap-2 max-h-56 overflow-y-auto">
                      {panel === 'product' && (
                        <>
                          <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" placeholder="Search products by name"
                            className="px-3 py-2 border border-[var(--lito-border)] rounded-[6px] font-body text-sm bg-[var(--cms-surface-2)] text-[var(--cms-field-text)] outline-none" />
                          {!!products.data?.ordered.length && <p className="font-body text-[11px] font-medium text-[var(--text-muted)]">Ordered by this customer</p>}
                          {products.data?.ordered.map((p) => (
                            <button key={p.product_id} type="button" disabled={send.isPending} onClick={() => send.mutate({ product: { id: p.product_id } })} className="flex items-center gap-2 text-left p-1.5 rounded-[6px] border border-[var(--lito-border)] font-body text-sm">
                              {p.image && <img src={p.image} alt="" className="w-9 h-9 rounded-[6px] object-cover" />}{p.name}
                            </button>
                          ))}
                          {!!products.data?.catalog.length && <p className="font-body text-[11px] font-medium text-[var(--text-muted)]">Catalogue</p>}
                          {products.data?.catalog.map((p) => (
                            <button key={p.product_id} type="button" disabled={send.isPending} onClick={() => send.mutate({ product: { id: p.product_id } })} className="text-left p-1.5 rounded-[6px] border border-[var(--lito-border)] font-body text-sm">{p.name}</button>
                          ))}
                        </>
                      )}
                      {panel === 'service' && (
                        <>
                          <p className="font-body text-[11px] font-medium text-[var(--text-muted)]">{products.data?.services.length ? 'Services' : 'No services yet'}</p>
                          {products.data?.services.map((p) => (
                            <button key={p.product_id} type="button" disabled={send.isPending} onClick={() => send.mutate({ service: { id: p.product_id } })} className="flex items-center gap-2 text-left p-1.5 rounded-[6px] border border-[var(--lito-border)] font-body text-sm">
                              {p.image && <img src={p.image} alt="" className="w-9 h-9 rounded-[6px] object-cover" />}{p.name}
                            </button>
                          ))}
                        </>
                      )}
                      {panel === 'order' && (
                        <>
                          <p className="font-body text-[11px] font-medium text-[var(--text-muted)]">{products.data?.orders.length ? 'Orders of this customer' : 'No orders found for this visitor (guests and unconfirmed emails have none). Paste an order link instead.'}</p>
                          {products.data?.orders.map((o) => (
                            <button key={o.order_id} type="button" disabled={send.isPending} onClick={() => send.mutate({ order: { id: o.order_id } })} className="text-left p-1.5 rounded-[6px] border border-[var(--lito-border)] font-body text-sm">
                              {o.number} · {o.status.replace(/_/g, ' ')}{o.total != null ? ` · ${o.currency ?? ''} ${o.total.toLocaleString()}` : ''}
                            </button>
                          ))}
                        </>
                      )}
                      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submitLink(panel, productLink) }}>
                        <input value={productLink} onChange={(e) => setProductLink(e.target.value)} type="url" inputMode="url" aria-label={`${panel} link`} placeholder={`Or paste a ${panel} link from your website`}
                          className="flex-1 px-3 py-2 border border-[var(--lito-border)] rounded-[6px] font-body text-sm bg-[var(--cms-surface-2)] text-[var(--cms-field-text)] outline-none" />
                        <button type="submit" disabled={!productLink.trim() || send.isPending} aria-label="Add this link" title="Add this link" className="w-9 h-9 grid place-items-center rounded-[6px] border border-[var(--lito-border)] disabled:opacity-40"><Check className="w-4 h-4" aria-hidden /></button>
                      </form>
                    </div>
                  )}
                  <form className="flex gap-2 p-3" onSubmit={(e) => { e.preventDefault(); if (draft.trim() && !send.isPending) send.mutate({ body: draft.trim() }) }}>
                    {([['link', 'Picture, video or PDF link', Link2], ['product', 'Send a product', Package], ['service', 'Send a service', Briefcase], ['order', 'Send an order', ReceiptText]] as const).map(([key, label, Icon]) => (
                      <button key={key} type="button" aria-pressed={panel === key} aria-label={label} title={label} onClick={() => openPanel(key)}
                        className={`w-9 h-9 grid place-items-center rounded-[6px] ${panel === key ? 'bg-[var(--cms-surface-2)]' : ''}`}><Icon className="w-4 h-4" aria-hidden /></button>
                    ))}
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
