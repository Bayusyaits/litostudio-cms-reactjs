// Floating helper in the CMS. Shown while the AI assistant is on; during the trial it answers on the platform key,
// afterwards on the organization's own Anthropic key. It already knows the business, catalogue and order counts, and the
// person can attach a product, an order, an article or the business profile (the page they are on is attached for them).
import { useState, useRef, useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Sparkles, Send, X, Paperclip, FileUp, Package, ReceiptText, FileText, Building2, Eraser } from 'lucide-react'
import { FILE_ACCEPT, MAX_FILES, readLocalFile, type LocalFile } from '@/lib/buddyFiles'
import { getErrorMessage, useOrgStore } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import { aiBuddyService, type Attach, type AttachType, type BuddyTurn } from '@/services/aiBuddy.service'
import { BUDDY_APPLIED, draftRoute, saveBuddyDraft, type BuddyProductDraft, type PendingDraft } from '@/lib/buddyDraft'
import type { BuddyContentDraft } from '@/services/aiBuddy.service'

// A path the helper names (like /products) becomes a link that opens that page.
function Linked({ text, go }: { text: string; go: (p: string) => void }) {
  return (
    <>
      {text.split(/(\/[a-z][a-z0-9/_-]*)/g).map((part, i) =>
        i % 2 ? <button key={i} type="button" onClick={() => go(part)} className="underline text-[var(--lito-gold-deep)] bg-transparent border-0 p-0 cursor-pointer font-inherit">{part}</button> : part,
      )}
    </>
  )
}

const KINDS: { type: AttachType; label: string; Icon: typeof Package }[] = [
  { type: 'product', label: 'Product', Icon: Package },
  { type: 'order', label: 'Order', Icon: ReceiptText },
  { type: 'content', label: 'Article', Icon: FileText },
  { type: 'profile', label: 'Business profile', Icon: Building2 },
]
type Chip = Attach & { label: string }
export const BUDDY_NAME = 'Buddy Dito'
/** A warm opening in the person's language, by their first name; shown on first open and after the chat is cleared. */
const greeting = (fullName: string | null | undefined) => {
  const first = (fullName ?? '').trim().split(/\s+/)[0] ?? ''
  const id = !/^en\b/i.test(navigator.language)
  return id
    ? `Halo${first ? ` Kak ${first}` : ''}! Saya ${BUDDY_NAME}, teman kerjamu di CMS. Aku sudah kenal bisnis, katalog, dan order kamu, jadi tinggal bilang saja yang mau dikerjakan. Misalnya: "buatkan produk paket foto keluarga harga 1-3 juta" atau "ganti deskripsi produk ini".`
    : `Hi${first ? ` ${first}` : ''}! I'm ${BUDDY_NAME}, your buddy in the CMS. I already know your business, catalogue and orders, so just tell me what to do. For example: "create a family photo package product, 1-3 million" or "rewrite this product's description".`
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function AiBuddy() {
  const orgId = useOrgStore((s) => s.org?.id)
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const [open, setOpen] = useState(false)
  // The remaining answers are shared by the whole team, so they are re-read while the helper is open and on every return to the tab.
  const status = useQuery({ queryKey: ['ai-buddy', orgId], queryFn: () => aiBuddyService.status(orgId!), enabled: !!orgId, staleTime: 5_000, refetchOnWindowFocus: true, refetchInterval: open ? 15_000 : false })
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [greeted, setGreeted] = useState(false)
  const [turns, setTurns] = useState<(BuddyTurn & { draft?: BuddyProductDraft | null; cdraft?: BuddyContentDraft | null; clarify?: boolean; greet?: boolean })[]>([])
  const [applying, setApplying] = useState(false)
  const [chips, setChips] = useState<Chip[]>([])
  const [files, setFiles] = useState<LocalFile[]>([])   // kept in this browser only, sent with each question until removed
  const fileInput = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState<Exclude<AttachType, 'profile'> | null>(null)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')   // what is actually searched: typing settles for a moment first
  useEffect(() => { const t = setTimeout(() => setTerm(search), 250); return () => clearTimeout(t) }, [search])
  const [menu, setMenu] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  // The product or order page the person is on is attached for them.
  const here = /^\/(products|orders)\/([^/]+)/.exec(pathname)
  const auto: Chip | null = here && UUID_RE.test(here[2]!) ? { type: here[1] === 'products' ? 'product' : 'order', id: here[2], label: here[1] === 'products' ? 'This product' : 'This order' } : null
  const all = [...(auto && !chips.some((c) => c.id === auto.id) ? [auto] : []), ...chips]

  const ask = useMutation({
    mutationFn: (messages: BuddyTurn[]) => aiBuddyService.ask(orgId!, { messages, path: pathname, attach: all.map(({ type, id }) => ({ type, id })), ...(files.length ? { files: files.map(({ name, mime, data }) => ({ name, mime, data })) } : {}) }),
    onSuccess: (a) => {
      setTurns((t) => [...t, { role: 'assistant', content: a.reply, draft: a.product_draft, cdraft: a.content_draft, clarify: a.clarify }])
      // The server counted this answer atomically; show its number now, then confirm with a fresh read.
      qc.setQueryData(['ai-buddy', orgId], (s: typeof status.data) => (s ? { ...s, trial_left: a.trial_left } : s))
      void status.refetch()
    },
    onError: (e) => { setTurns((t) => [...t, { role: 'assistant', content: getErrorMessage(e) }]); void status.refetch() },
  })
  const found = useQuery({ queryKey: ['ai-buddy-attachables', orgId, picking, term], queryFn: () => aiBuddyService.attachables(orgId!, picking!, term), enabled: !!orgId && !!picking, staleTime: 30_000 })
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [turns, ask.isPending, open])
  // First time the helper opens (and again after Clear), it greets by name. This costs nothing: no model call.
  useEffect(() => {
    if (open && !greeted && turns.length === 0) { setTurns([{ role: 'assistant', content: greeting(user?.full_name), greet: true }]); setGreeted(true) }
  }, [open, greeted, turns.length, user?.full_name])
  const clear = () => { setTurns([]); setChips([]); setFiles([]); setGreeted(false); setMenu(false); setPicking(null); setText('') }

  if (!orgId || !status.data?.active) return null

  // Waiting for an answer or for a form to fill up: the controls stay off, unless the helper asked the person a question.
  const last = turns[turns.length - 1]
  const asked = last?.role === 'assistant' && (last.clarify || /\?\s*$/.test(last.content.trim()))
  const exhausted = status.data?.trial_left === 0
  const locked = ((ask.isPending || applying) && !(asked && !ask.isPending))
  // The listener is added before the draft is handed over: an open form fills in at once, before the next render.
  const apply = (d: PendingDraft) => {
    setApplying(true)
    let guard: ReturnType<typeof setTimeout>
    const done = () => { clearTimeout(guard); window.removeEventListener(BUDDY_APPLIED, done); setApplying(false); setTurns((t) => [...t, { role: 'assistant', content: 'Done. Every field is filled in. Check them, then save.' }]) }
    window.addEventListener(BUDDY_APPLIED, done)
    guard = setTimeout(() => { window.removeEventListener(BUDDY_APPLIED, done); setApplying(false) }, 12_000)  // frees the helper if the page never answers
    saveBuddyDraft(d)
    navigate(draftRoute(d))
  }

  const send = () => {
    const content = text.trim()
    if (!content || locked) return
    const next = [...turns, { role: 'user' as const, content }]
    setTurns(next); setText('')
    ask.mutate(next.filter((t) => !t.greet).slice(-10).map(({ role, content }) => ({ role, content })))
  }
  const addFiles = async (list: FileList | null) => {
    setMenu(false)
    for (const f of Array.from(list ?? [])) {
      try {
        if (files.length >= MAX_FILES) throw new Error(`Attach at most ${MAX_FILES} files.`)
        const lf = await readLocalFile(f)
        setFiles((l) => (l.length >= MAX_FILES ? l : [...l, lf]))
      } catch (e) { setTurns((t) => [...t, { role: 'assistant', content: getErrorMessage(e) }]) }
    }
    if (fileInput.current) fileInput.current.value = ''
  }
  const add = (c: Chip) => { setChips((l) => (l.some((x) => x.type === c.type && x.id === c.id) || l.length >= 4 ? l : [...l, c])); setPicking(null); setMenu(false); setSearch('') }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <section aria-label="CMS helper" className="w-[360px] max-w-[calc(100vw-2rem)] h-[500px] max-h-[75vh] flex flex-col rounded-lg border border-[var(--lito-border)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-xl overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3 border-b border-[var(--lito-border)]">
            <div>
              <p className="m-0 font-body text-sm font-semibold text-[var(--text-primary)]">{BUDDY_NAME}</p>
              <p className="m-0 font-body text-[11px] text-[var(--text-muted)]">Knows your business, catalogue and orders{status.data.trial_left !== null ? ` · ${status.data.trial_left} free answers left` : ''}</p>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" aria-label="Clear chat" title="Clear chat" onClick={clear} disabled={locked} className="bg-transparent border-0 cursor-pointer text-[var(--text-muted)] disabled:opacity-40"><Eraser className="w-4 h-4" /></button>
              <button type="button" aria-label="Close helper" onClick={() => setOpen(false)} className="bg-transparent border-0 cursor-pointer text-[var(--text-muted)]"><X className="w-4 h-4" /></button>
            </div>
          </header>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
            {turns.map((t, i) => (
              <p key={i} className={`m-0 font-body text-sm whitespace-pre-line break-words rounded-md px-3 py-2 border border-[var(--lito-border)] text-[var(--text-primary)] ${t.role === 'user' ? 'ml-8 bg-[var(--surface-page)]' : 'mr-8 bg-[var(--cms-card-bg)]'}`}>
                {t.role === 'assistant' ? <Linked text={t.content} go={(p) => navigate(p)} /> : t.content}
                {t.draft && (
                  <span className="block mt-2 rounded-md border border-[var(--lito-border)] bg-[var(--surface-raised)] p-2 text-xs">
                    <strong className="block">{t.draft.name}</strong>
                    {t.draft.price !== undefined && <span className="block">Price {t.draft.price}</span>}
                    {!!t.draft.variants?.length && <span className="block">Variants: {t.draft.variants.map((v) => `${v.name}${v.price !== undefined ? ` (${v.price})` : ''}`).join(', ')}</span>}
                    {!!t.draft.related_services?.length && <span className="block">Services: {t.draft.related_services.join(', ')}</span>}
                    <button type="button" disabled={locked} onClick={() => apply({ kind: 'product', mode: t.draft!.mode ?? 'new', target_id: t.draft!.target_id, data: t.draft! })}
                      className="mt-2 px-3 py-1 rounded-md border-0 cursor-pointer bg-[var(--lito-gold-deep)] text-white font-body text-xs disabled:opacity-50 disabled:cursor-not-allowed">{applying ? 'Filling the form…' : t.draft.mode === 'edit' ? 'Apply to this product' : 'Apply to a new product'}</button>
                  </span>
                )}
                {t.cdraft && (
                  <span className="block mt-2 rounded-md border border-[var(--lito-border)] bg-[var(--surface-raised)] p-2 text-xs">
                    <strong className="block">{t.cdraft.mode === 'edit' ? 'Change' : 'New'} {t.cdraft.module}</strong>
                    {Object.entries(t.cdraft.fields).filter(([k]) => k !== 'body').slice(0, 4).map(([k, v]) => <span key={k} className="block">{k}: {Array.isArray(v) ? v.join(', ') : String(v).slice(0, 90)}</span>)}
                    <button type="button" disabled={locked} onClick={() => apply({ kind: 'content', module: t.cdraft!.module, mode: t.cdraft!.mode, target_id: t.cdraft!.target_id, data: t.cdraft!.fields })}
                      className="mt-2 px-3 py-1 rounded-md border-0 cursor-pointer bg-[var(--lito-gold-deep)] text-white font-body text-xs disabled:opacity-50 disabled:cursor-not-allowed">{applying ? 'Filling the form…' : t.cdraft.mode === 'edit' ? 'Apply changes' : 'Apply to a new entry'}</button>
                  </span>
                )}
              </p>
            ))}
            {ask.isPending && <p className="m-0 font-body text-xs text-[var(--text-muted)]">Thinking… please wait</p>}
            {applying && <p className="m-0 font-body text-xs text-[var(--text-muted)]">Filling in the form…</p>}
            <div ref={end} />
          </div>
          {menu && (
            <div className="border-t border-[var(--lito-border)] bg-[var(--cms-card-bg)] p-3 space-y-2">
              {!picking ? (
                <div className="grid grid-cols-2 gap-2">
                  {KINDS.map(({ type, label, Icon }) => (
                    <button key={type} type="button" onClick={() => (type === 'profile' ? add({ type, label }) : setPicking(type))}
                      className="flex items-center gap-2 px-3 py-2 rounded-md border border-[var(--lito-border)] bg-transparent text-[var(--text-primary)] font-body text-xs cursor-pointer"><Icon className="w-4 h-4" />{label}</button>
                  ))}
                  <button type="button" onClick={() => fileInput.current?.click()}
                    className="flex items-center gap-2 px-3 py-2 rounded-md border border-[var(--lito-border)] bg-transparent text-[var(--text-primary)] font-body text-xs cursor-pointer"><FileUp className="w-4 h-4" />File</button>
                </div>
              ) : (
                <>
                  <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={picking === 'order' ? 'Buyer name or status' : 'Search by name'} aria-label="Search to attach"
                    className="w-full h-8 px-3 rounded-md border border-[var(--lito-border)] bg-[var(--cms-input-bg)] text-[var(--cms-field-text)] font-body text-xs" />
                  <ul className="list-none m-0 p-0 max-h-32 overflow-y-auto">
                    {(found.data ?? []).map((r) => (
                      <li key={r.id}><button type="button" onClick={() => add({ type: r.type, id: r.id, label: r.label })} className="w-full text-left px-2 py-1.5 rounded bg-transparent border-0 cursor-pointer text-[var(--text-primary)] font-body text-xs hover:bg-[var(--cms-nav-hover)]">
                        {r.label}<span className="block text-[var(--text-muted)]">{r.sub}</span></button></li>
                    ))}
                    {found.isSuccess && found.data.length === 0 && <li className="font-body text-xs text-[var(--text-muted)] px-2 py-1">Nothing found.</li>}
                  </ul>
                </>
              )}
            </div>
          )}
          <input ref={fileInput} type="file" multiple accept={FILE_ACCEPT} className="hidden" onChange={(e) => void addFiles(e.target.files)} />
          {files.length > 0 && (
            <ul className="list-none m-0 px-3 pt-2 flex flex-wrap gap-1.5 border-t border-[var(--lito-border)]" aria-label="Attached files, kept in this browser">
              {files.map((f) => (
                <li key={f.name} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--lito-border)] font-body text-[11px] text-[var(--text-primary)]">
                  <FileUp className="w-3 h-3" aria-hidden />{f.name}
                  <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((l) => l.filter((x) => x !== f))} className="bg-transparent border-0 p-0 cursor-pointer text-[var(--text-muted)]"><X className="w-3 h-3" /></button>
                </li>
              ))}
            </ul>
          )}
          {all.length > 0 && (
            <ul className="list-none m-0 px-3 pt-2 flex flex-wrap gap-1.5 border-t border-[var(--lito-border)]">
              {all.map((c) => (
                <li key={`${c.type}:${c.id ?? ''}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[var(--lito-border)] font-body text-[11px] text-[var(--text-primary)]">
                  {c.label}
                  {c !== auto && <button type="button" aria-label={`Remove ${c.label}`} onClick={() => setChips((l) => l.filter((x) => x !== c))} className="bg-transparent border-0 p-0 cursor-pointer text-[var(--text-muted)]"><X className="w-3 h-3" /></button>}
                </li>
              ))}
            </ul>
          )}
          {status.data.trial_left !== null && status.data.trial_left <= 3 && (
            <p role={status.data.trial_left === 0 ? 'alert' : 'status'} className={`m-0 px-3 py-2 font-body text-xs border-t border-[var(--lito-border)] ${status.data.trial_left === 0 ? 'text-[#b3261e]' : 'text-[#9a6700]'}`}>
              {status.data.trial_left === 0 ? 'The free answers are used up. ' : `Only ${status.data.trial_left} free answer${status.data.trial_left === 1 ? '' : 's'} left. `}
              <Link to="/ai-assistant" className="underline">Add your own Anthropic key</Link> to keep going.
            </p>
          )}
          <form className="flex gap-2 p-3 border-t border-[var(--lito-border)]" onSubmit={(e) => { e.preventDefault(); send() }}>
            <button type="button" aria-label="Attach" aria-expanded={menu} disabled={locked} onClick={() => { setMenu((m) => !m); setPicking(null) }} className="h-9 w-9 shrink-0 grid place-items-center rounded-md border border-[var(--lito-border)] bg-transparent cursor-pointer text-[var(--text-muted)]"><Paperclip className="w-4 h-4" /></button>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={exhausted ? 'Free answers used up' : locked ? 'Please wait…' : 'Ask about the CMS'} aria-label="Message" disabled={locked || exhausted}
              className="flex-1 min-w-0 h-9 px-3 rounded-md border border-[var(--lito-border)] bg-[var(--cms-input-bg)] text-[var(--cms-field-text)] font-body text-sm" />
            <button type="submit" aria-label="Send" disabled={!text.trim() || locked || exhausted} className="h-9 w-9 shrink-0 grid place-items-center rounded-md border-0 cursor-pointer bg-[var(--lito-gold-deep)] text-white disabled:opacity-50"><Send className="w-4 h-4" /></button>
          </form>
        </section>
      )}
      <button type="button" aria-label={open ? 'Close helper' : 'Open helper'} aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="h-12 w-12 grid place-items-center rounded-full border-0 cursor-pointer shadow-lg bg-[var(--lito-gold-deep)] text-white"><Sparkles className="w-5 h-5" /></button>
    </div>
  )
}
