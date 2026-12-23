// Client for apps/backend/src/modules/chat/chat.cms.routes.ts (the live chat inbox).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type ChatStatus = 'open' | 'closed'
export interface Conversation {
  id: string; site_id: string; customer_id: string | null; visitor_key: string; visitor_name: string | null; visitor_email: string | null
  status: ChatStatus; last_message_at: string; last_message_preview: string | null; unread_staff: number; created_at: string
  ticket_id: string | null; ticket_number: string | null
  wants_human: boolean; suspended: boolean; cs_code: string | null; last_seen_at: string | null; presence: Presence
}
/** green online, orange on the website with the chat closed, red left the website, grey not seen for a day */
export type Presence = 'online' | 'away' | 'offline' | 'inactive'
export type MessageKind = 'text' | 'image' | 'video' | 'pdf' | 'product' | 'service' | 'order' | 'ticket'
export interface OrderCard { order_id: string; number: string; status: string; payment_status: string | null; total: number | null; currency: string | null; placed_at: string }
export interface FileAttachment { url: string; name: string; host: string; size: number | null }
export interface ProductCard { product_id: string; slug: string; name: string; image: string | null; price: number | null; currency: string | null }
export interface ChatMessage { id: string; sender: 'visitor' | 'staff' | 'system' | 'ai'; body: string; kind: MessageKind; attachment: (FileAttachment & ProductCard & Partial<OrderCard> & { number?: string; ticket_id?: string; subject?: string }) | null; created_at: string }
type Ref = { id?: string; link?: string }
export interface AttachPick { kind: Exclude<MessageKind, 'text'>; ref: Ref; attachment: Partial<FileAttachment & ProductCard & OrderCard> & { number?: string; subject?: string; status?: string } }
export interface Outgoing { body?: string; link?: string; product?: Ref; service?: Ref; order?: Ref; ticket?: Ref }

export type TemplateKey = 'closed' | 'first_chat' | 'waiting'
export type Templates = Record<TemplateKey, { own: string | null; default: string | null }>
export interface ChatHours { enabled: boolean; tz: string; open_time: string; close_time: string; days: number[]; holidays: string[] }

export interface AiSettings {
  enabled: boolean; delay_seconds: number; notes: string; has_own_key: boolean; key_last4: string | null
  trial_used: number; trial_max: number; trial_available: boolean; last_error: string | null
}
export type AiSettingsInput = Partial<Pick<AiSettings, 'enabled' | 'delay_seconds' | 'notes'>> & { api_key?: string | null }

const BASE = '/api/v1/cms/chat'

export const chatService = {
  async ping(state: 'active' | 'away') { await http.post(`${BASE}/presence`, { state }) },
  async templates() { return (await http.get<ApiResponse<Templates>>(`${BASE}/templates`)).data },
  async saveTemplates(input: Partial<Record<TemplateKey, string | null>>) { return (await http.put<ApiResponse<Templates>>(`${BASE}/templates`, input)).data },
  async hours() { return (await http.get<ApiResponse<ChatHours>>(`${BASE}/hours`)).data },
  async saveHours(input: Partial<ChatHours>) { return (await http.put<ApiResponse<ChatHours>>(`${BASE}/hours`, input)).data },
  async aiSettings() { return (await http.get<ApiResponse<AiSettings>>(`${BASE}/ai`)).data },
  async saveAiSettings(input: AiSettingsInput) { return (await http.put<ApiResponse<AiSettings>>(`${BASE}/ai`, input)).data },
  async list(status: ChatStatus) {
    const res = await http.get<{ data: Conversation[]; meta: { total: number } }>(`${BASE}/conversations?status=${status}&limit=50`)
    return { rows: res.data, total: res.meta.total }
  },
  async messages(id: string) {
    return (await http.get<ApiResponse<ChatMessage[]>>(`${BASE}/conversations/${id}/messages`)).data
  },
  async send(id: string, message: Outgoing) {
    return (await http.post<ApiResponse<ChatMessage>>(`${BASE}/conversations/${id}/messages`, message)).data
  },
  /** Recognises a pasted address or searches by name. Nothing is sent. */
  async resolve(conversationId: string, q: string) {
    const params = new URLSearchParams({ conversation_id: conversationId, q })
    return (await http.get<ApiResponse<{ mode: 'link' | 'search'; results: AttachPick[] }>>(`${BASE}/resolve?${params}`)).data
  },
  async createTicket(id: string, input: { subject?: string } = {}) {
    return (await http.post<ApiResponse<{ ticket_id: string; number: string }>>(`${BASE}/conversations/${id}/ticket`, input)).data
  },
  async setStatus(id: string, status: ChatStatus) {
    return (await http.patch<ApiResponse<{ id: string; status: ChatStatus }>>(`${BASE}/conversations/${id}`, { status })).data
  },
}

/** What the inbox calls a visitor: the name they gave, else their email, else a short guest label. */
export const visitorLabel = (c: Pick<Conversation, 'visitor_name' | 'visitor_email' | 'visitor_key'>) =>
  c.visitor_name || c.visitor_email || `Guest ${c.visitor_key.slice(0, 4)}`

/** Catches an obvious typo in a pasted address before asking the server; returns a message, or '' when it looks fine. */
export function urlProblem(raw: string): string {
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) return ''
  try {
    const u = new URL(raw)
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return 'Enter a valid link without a username or password.'
  } catch { return 'Enter a valid link, for example https://example.com/photo.jpg' }
  return ''
}
export const looksLikeUrl = (raw: string) => /^[a-z][a-z0-9+.-]*:/i.test(raw.trim())
