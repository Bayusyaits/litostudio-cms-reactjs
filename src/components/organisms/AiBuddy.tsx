// Floating helper in the CMS. Shown while the AI assistant is on and the plan includes it; during the trial
// it answers on the platform key, afterwards on the organization's own Anthropic key.
import { useState, useRef, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Sparkles, Send, X } from 'lucide-react'
import { getErrorMessage, useOrgStore, useWebsiteStore } from '@litostudio/ui-cms'
import { useAiAssistantAvailable } from '@/hooks/useMenuTree'
import { aiBuddyService, type BuddyTurn } from '@/services/aiBuddy.service'

// A path the helper names (like /products) becomes a link that opens that page.
function Linked({ text, go }: { text: string; go: (p: string) => void }) {
  return (
    <>
      {text.split(/(\/[a-z][a-z0-9/_-]*)/g).map((part, i) =>
        i % 2 ? <button key={i} type="button" onClick={() => go(part)} className="underline text-[var(--lito-gold-deep)] bg-transparent border-0 p-0 cursor-pointer font-inherit">{part}</button> : part)}
    </>
  )
}

export function AiBuddy() {
  const orgId = useOrgStore((s) => s.org?.id)
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const planned = useAiAssistantAvailable(siteId)
  const status = useQuery({ queryKey: ['ai-buddy', orgId], queryFn: () => aiBuddyService.status(orgId!), enabled: !!orgId && planned, staleTime: 10 * 60_000, refetchOnWindowFocus: false })
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [turns, setTurns] = useState<BuddyTurn[]>([])
  const end = useRef<HTMLDivElement>(null)

  const ask = useMutation({
    mutationFn: (messages: BuddyTurn[]) => aiBuddyService.ask(orgId!, { messages, path: pathname }),
    onSuccess: (a) => setTurns((t) => [...t, { role: 'assistant', content: a.reply }]),
    onError: (e) => { setTurns((t) => [...t, { role: 'assistant', content: getErrorMessage(e) }]); void status.refetch() },
  })
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [turns, ask.isPending, open])

  if (!planned || !orgId || !status.data?.active) return null

  const send = () => {
    const content = text.trim()
    if (!content || ask.isPending) return
    const next = [...turns, { role: 'user' as const, content }]
    setTurns(next); setText('')
    ask.mutate(next.slice(-10))
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <section aria-label="CMS helper" className="w-[340px] max-w-[calc(100vw-2rem)] h-[460px] max-h-[70vh] flex flex-col rounded-lg border border-[var(--lito-border)] bg-[var(--lito-surface,var(--lito-cream))] shadow-xl overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3 border-b border-[var(--lito-border)]">
            <div>
              <p className="m-0 font-body text-sm font-semibold text-[var(--text-primary)]">Helper</p>
              {status.data.trial_left !== null && <p className="m-0 font-body text-[11px] text-[var(--text-muted)]">Free trial: {status.data.trial_left} answers left</p>}
            </div>
            <button type="button" aria-label="Close helper" onClick={() => setOpen(false)} className="bg-transparent border-0 cursor-pointer text-[var(--text-muted)]"><X className="w-4 h-4" /></button>
          </header>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
            {turns.length === 0 && <p className="m-0 font-body text-sm text-[var(--text-muted)]">Ask where to find something or how to do a task in the CMS, for example "How do I add a product?"</p>}
            {turns.map((t, i) => (
              <p key={i} className={`m-0 font-body text-sm whitespace-pre-line break-words rounded-md px-3 py-2 ${t.role === 'user' ? 'ml-8 bg-[var(--lito-cream-alt)] text-[var(--text-primary)]' : 'mr-8 border border-[var(--lito-border)] text-[var(--text-primary)]'}`}>
                {t.role === 'assistant' ? <Linked text={t.content} go={(p) => { navigate(p); setOpen(false) }} /> : t.content}
              </p>
            ))}
            {ask.isPending && <p className="m-0 font-body text-xs text-[var(--text-muted)]">Thinking…</p>}
            <div ref={end} />
          </div>
          <form className="flex gap-2 p-3 border-t border-[var(--lito-border)]" onSubmit={(e) => { e.preventDefault(); send() }}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Ask about the CMS" aria-label="Message"
              className="flex-1 min-w-0 h-9 px-3 rounded-md border border-[var(--lito-border)] bg-transparent font-body text-sm text-[var(--text-primary)]" />
            <button type="submit" aria-label="Send" disabled={!text.trim() || ask.isPending} className="h-9 w-9 grid place-items-center rounded-md border-0 cursor-pointer bg-[var(--lito-gold-deep)] text-white disabled:opacity-50"><Send className="w-4 h-4" /></button>
          </form>
        </section>
      )}
      <button type="button" aria-label={open ? 'Close helper' : 'Open helper'} aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="h-12 w-12 grid place-items-center rounded-full border-0 cursor-pointer shadow-lg bg-[var(--lito-gold-deep)] text-white"><Sparkles className="w-5 h-5" /></button>
    </div>
  )
}
