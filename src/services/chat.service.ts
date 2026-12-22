// Client for apps/backend/src/modules/chat/chat.cms.routes.ts (the live chat inbox).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type ChatStatus = 'open' | 'closed'
export interface Conversation {
  id: string; site_id: string; customer_id: string | null; visitor_key: string; visitor_name: string | null; visitor_email: string | null
  status: ChatStatus; last_message_at: string; last_message_preview: string | null; unread_staff: number; created_at: string
  ticket_id: string | null; ticket_number: string | null
}
export type MessageKind = 'text' | 'image' | 'video' | 'pdf' | 'product' | 'service' | 'order' | 'ticket'
export interface OrderCard { order_id: string; number: string; status: string; payment_status: string | null; total: number | null; currency: string | null; placed_at: string }
export interface FileAttachment { url: string; name: string; host: string; size: number | null }
export interface ProductCard { product_id: string; slug: string; name: string; image: string | null; price: number | null; currency: string | null }
export interface ChatMessage { id: string; sender: 'visitor' | 'staff'; body: string; kind: MessageKind; attachment: (FileAttachment & ProductCard & Partial<OrderCard> & { number?: string; ticket_id?: string }) | null; created_at: string }
type Ref = { id?: string; link?: string }
export interface Outgoing { body?: string; link?: string; product?: Ref; service?: Ref; order?: Ref }

const BASE = '/api/v1/cms/chat'

export const chatService = {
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
  async products(conversationId: string, search: string) {
    const q = new URLSearchParams({ conversation_id: conversationId, ...(search ? { search } : {}) })
    return (await http.get<ApiResponse<{ ordered: ProductCard[]; catalog: Array<{ product_id: string; name: string }>; orders: OrderCard[]; services: ProductCard[] }>>(`${BASE}/products?${q}`)).data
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

/** Checks an address typed or pasted into a link box before it is sent; returns a message to show, or '' when fine. */
export function urlProblem(raw: string, kind: 'file' | 'site'): string {
  let u: URL
  try { u = new URL(raw.trim()) } catch { return 'Enter a valid link, for example https://example.com/photo.jpg' }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return 'Enter a valid link without a username or password.'
  if (kind === 'file' && u.protocol !== 'https:') return 'The link must start with https:// and open straight to a picture, video or PDF.'
  return ''
}
