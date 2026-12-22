// Client for apps/backend/src/modules/chat/chat.cms.routes.ts (the live chat inbox).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type ChatStatus = 'open' | 'closed'
export interface Conversation {
  id: string; site_id: string; customer_id: string | null; visitor_key: string; visitor_name: string | null; visitor_email: string | null
  status: ChatStatus; last_message_at: string; last_message_preview: string | null; unread_staff: number; created_at: string
}
export interface ChatMessage { id: string; sender: 'visitor' | 'staff'; body: string; created_at: string }

const BASE = '/api/v1/cms/chat'

export const chatService = {
  async list(status: ChatStatus) {
    const res = await http.get<{ data: Conversation[]; meta: { total: number } }>(`${BASE}/conversations?status=${status}&limit=50`)
    return { rows: res.data, total: res.meta.total }
  },
  async messages(id: string) {
    return (await http.get<ApiResponse<ChatMessage[]>>(`${BASE}/conversations/${id}/messages`)).data
  },
  async send(id: string, body: string) {
    return (await http.post<ApiResponse<ChatMessage>>(`${BASE}/conversations/${id}/messages`, { body })).data
  },
  async setStatus(id: string, status: ChatStatus) {
    return (await http.patch<ApiResponse<{ id: string; status: ChatStatus }>>(`${BASE}/conversations/${id}`, { status })).data
  },
}

/** What the inbox calls a visitor: the name they gave, else their email, else a short guest label. */
export const visitorLabel = (c: Pick<Conversation, 'visitor_name' | 'visitor_email' | 'visitor_key'>) =>
  c.visitor_name || c.visitor_email || `Guest ${c.visitor_key.slice(0, 4)}`
