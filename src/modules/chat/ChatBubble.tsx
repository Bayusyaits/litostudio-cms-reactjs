// One chat message: text, picture, video, PDF card or product card. Files are never embedded as pages: a picture and a
// video are shown in place, a PDF is a card that opens in a new tab, and every outside link gets noopener/noreferrer.
import { useState } from 'react'
import { FileText } from 'lucide-react'
import { formatTime } from '@litostudio/ui-cms'
import type { ChatMessage } from '@/services/chat.service'

const size = (n: number | null) => (n ? (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`) : '')
const REL = 'noopener noreferrer nofollow'

const SYSTEM_NOTE: Record<string, string> = {
  idle_timeout: 'Chat ended: no message for 30 minutes.',
  welcome: 'Automatic welcome sent to the visitor.',
  human_requested: 'The visitor asked for CS. The AI assistant stopped; please reply.',
  blocked: 'A message from the visitor was blocked: negative language (warning recorded).',
  suspended: 'The visitor was suspended from chat for negative language. Only a super admin can unlock them.',
}

export function ChatBubble({ m }: { m: ChatMessage }) {
  const [broken, setBroken] = useState(false)
  const [shown, setShown] = useState(false)
  const a = m.attachment
  const mine = m.sender === 'staff' || m.sender === 'ai'
  if (m.sender === 'system') return <p className="self-center text-xs opacity-70 text-center my-1">{SYSTEM_NOTE[m.body] ?? (m.body.includes(' ') ? m.body : SYSTEM_NOTE.idle_timeout)}</p>
  // A visitor's picture or video lives on someone else's server: loading it tells that server who is reading. Staff choose to load it.
  const hold = !mine && !shown && !!a && (m.kind === 'image' || m.kind === 'video')
  return (
    <div className={`max-w-[80%] px-3 py-2 rounded-[10px] font-body text-sm break-words flex flex-col gap-1 ${mine ? 'self-end bg-[var(--lito-teal,#0f766e)] text-white' : 'self-start bg-[var(--cms-surface-2)]'}`}>
      {m.sender === 'ai' && <span className="text-[10px] font-semibold opacity-80">AI assistant</span>}
      {hold && a && (
        <button type="button" onClick={() => setShown(true)} className="flex items-center gap-2 rounded-[8px] bg-black/10 p-2 text-left">
          <span className="w-9 h-9 rounded-[6px] bg-white/25 grid place-items-center text-xs font-bold" aria-hidden>{m.kind === 'image' ? 'IMG' : 'VID'}</span>
          <span className="min-w-0"><strong className="block truncate text-[13px]">Load {m.kind === 'image' ? 'picture' : 'video'}</strong><small className="opacity-70 text-[11px]">From {a.host}. Only load files you trust.</small></span>
        </button>
      )}
      {!hold && m.kind === 'image' && a && (broken
        ? <a href={a.url} target="_blank" rel={REL} className="underline">{a.name}</a>
        : <a href={a.url} target="_blank" rel={REL}><img src={a.url} alt={a.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="rounded-[8px] max-h-56 w-full object-cover" /></a>)}
      {!hold && m.kind === 'video' && a && <video src={a.url} controls preload="metadata" playsInline controlsList="nodownload noremoteplayback" className="rounded-[8px] max-h-56 w-full bg-black/20" />}
      {m.kind === 'pdf' && a && (
        <a href={a.url} target="_blank" rel={REL} className="flex items-center gap-2 rounded-[8px] bg-black/10 p-2 no-underline text-inherit">
          <span className="w-9 h-9 rounded-[6px] bg-red-600 text-white grid place-items-center"><FileText className="w-4 h-4" aria-hidden /></span>
          <span className="min-w-0"><strong className="block truncate text-[13px]">{a.name}</strong><small className="opacity-70 text-[11px]">PDF · {a.host}{a.size ? ` · ${size(a.size)}` : ''}</small></span>
        </a>
      )}
      {m.kind === 'product' && a && (
        <div className="flex items-center gap-2 rounded-[8px] bg-black/10 p-2">
          {a.image && <img src={a.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-11 h-11 rounded-[6px] object-cover" />}
          <span className="min-w-0"><strong className="block truncate text-[13px]">{a.name}</strong><small className="opacity-70 text-[11px]">Product{a.price != null ? ` · ${a.currency ?? ''} ${a.price.toLocaleString()}` : ''}</small></span>
        </div>
      )}
      {m.kind === 'service' && a && (
        <div className="flex items-center gap-2 rounded-[8px] bg-black/10 p-2">
          {a.image && <img src={a.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="w-11 h-11 rounded-[6px] object-cover" />}
          <span className="min-w-0"><strong className="block truncate text-[13px]">{a.name}</strong><small className="opacity-70 text-[11px]">Service{a.price != null ? ` · ${a.currency ?? ''} ${a.price.toLocaleString()}` : ''}</small></span>
        </div>
      )}
      {m.kind === 'order' && a && (
        <div className="flex items-center gap-2 rounded-[8px] bg-black/10 p-2">
          <span className="w-9 h-9 rounded-[6px] bg-white/25 grid place-items-center text-sm font-bold" aria-hidden>#</span>
          <span className="min-w-0"><strong className="block truncate text-[13px]">Order {a.number}</strong><small className="opacity-70 text-[11px]">{(a.status ?? '').replace(/_/g, ' ')}{a.total != null ? ` · ${a.currency ?? ''} ${a.total.toLocaleString()}` : ''}</small></span>
        </div>
      )}
      {m.kind === 'ticket' && a && (
        <div className="flex items-center gap-2 rounded-[8px] bg-black/10 p-2">
          <span className="w-9 h-9 rounded-[6px] bg-white/25 grid place-items-center text-sm font-bold" aria-hidden>#</span>
          <span className="min-w-0"><strong className="block truncate text-[13px]">Ticket {a.number}</strong><small className="opacity-80 text-[11px]">{a.subject || 'Sent to the visitor in the chat'}</small></span>
        </div>
      )}
      {!hold && (m.kind === 'image' || m.kind === 'video') && a && <small className="opacity-70 text-[11px]">{a.host}</small>}
      {m.body && m.kind !== 'ticket' && <span className="whitespace-pre-wrap">{m.body}</span>}
      <time className="block text-[10px] opacity-70">{formatTime(m.created_at)}</time>
    </div>
  )
}
