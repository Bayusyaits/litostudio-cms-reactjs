// Colours that tell the team at a glance where a visitor is, and which chats asked for a person.
import { useEffect } from 'react'
import { chatService, type Presence } from '@/services/chat.service'

export const PRESENCE: Record<Presence, { color: string; label: string }> = {
  online:   { color: '#16a34a', label: 'Online, on the website now' },
  away:     { color: '#f97316', label: 'Away, tab hidden or idle' },
  offline:  { color: '#dc2626', label: 'Left the website' },
  inactive: { color: '#9ca3af', label: 'Not seen for over a day' },
}

export function PresenceDot({ presence }: { presence: Presence }) {
  const p = PRESENCE[presence]
  return <span role="img" aria-label={p.label} title={p.label} className="inline-block w-2.5 h-2.5 rounded-full shrink-0 align-middle" style={{ background: p.color }} />
}

export function PresenceLegend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 px-3 py-1.5 border-b border-[var(--lito-border)] font-body text-[10px] text-[var(--text-muted)]" aria-label="Colour guide">
      {(Object.keys(PRESENCE) as Presence[]).map((k) => <li key={k} className="flex items-center gap-1"><PresenceDot presence={k} />{PRESENCE[k].label}</li>)}
    </ul>
  )
}

/** The visitor typed "CS" (or similar): this chat needs a person. */
export function CsBadge({ code }: { code: string }) {
  return <span title="The visitor asked to talk to CS" className="font-body text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] text-white shrink-0" style={{ background: '#7c3aed' }}>{code}</span>
}

const IDLE_MS = 120_000

/**
 * While the Live chat page is open, tell visitors the team is here: active with the tab in front and recent activity,
 * away when hidden or idle for 2 minutes. Closing the page simply stops the pings, so the team reads as offline
 * after about a minute and a half.
 */
export function useStaffPresence(): void {
  useEffect(() => {
    let last = Date.now()
    const seen = () => { last = Date.now() }
    const ping = () => void chatService.ping(document.visibilityState === 'visible' && Date.now() - last < IDLE_MS ? 'active' : 'away').catch(() => undefined)
    const events = ['pointermove', 'keydown', 'scroll', 'touchstart']
    events.forEach((e) => window.addEventListener(e, seen, { passive: true }))
    document.addEventListener('visibilitychange', ping)
    ping()
    const timer = setInterval(ping, 25_000)
    return () => {
      clearInterval(timer)
      events.forEach((e) => window.removeEventListener(e, seen))
      document.removeEventListener('visibilitychange', ping)
    }
  }, [])
}
