// Client for apps/backend/src/modules/support/support.cms.routes.ts.
// storefront = shoppers writing to this website (you answer); platform = your requests to Lito Studio support.
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type SupportChannel = 'storefront' | 'platform'
export type TicketStatus = 'open' | 'pending' | 'resolved' | 'closed'
export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent'
export type StatusFilter = 'opened' | 'closed'

export interface TicketAttachment { url: string; name: string | null; size: number | null }
export interface Ticket {
  id: string; number: string; channel: SupportChannel; subject: string; status: TicketStatus; priority: TicketPriority
  reporter_email: string | null; reporter_name: string | null; category_slug: string | null
  reference_type: string | null; reference_id: string | null
  last_reply_at: string | null; last_reply_by: 'requester' | 'agent' | null; created_at: string; updated_at: string
  /** staff side only */ internal_notes?: string | null
}
export interface TicketMessage {
  id: string; author_type: 'requester' | 'agent' | 'system'; author_name: string | null; body: string
  internal?: boolean; attachments: TicketAttachment[]; created_at: string
}
export interface Category { slug: string; name: string; description: string | null }
export interface Counts { opened: number; closed: number; open: number; pending: number; resolved: number }

export interface NewRequest {
  category: string; subject: string; body: string; priority?: TicketPriority
  reference_type?: 'order' | 'domain' | 'invoice' | 'page' | 'product' | 'other'; reference_id?: string; attachments?: TicketAttachment[]
}

const BASE = '/api/v1/cms/support'
const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v))
  return `?${p.toString()}`
}

export const supportService = {
  async categories(channel: SupportChannel) {
    return (await http.get<ApiResponse<Category[]>>(`${BASE}/categories${qs({ channel })}`)).data
  },
  async list(p: { channel: SupportChannel; status?: StatusFilter; search?: string; limit: number; offset: number }) {
    const res = await http.get<{ data: Ticket[]; meta: { total: number; limit: number; offset: number } }>(`${BASE}/tickets${qs(p)}`)
    return { rows: res.data, total: res.meta.total }
  },
  async counts(channel: SupportChannel) {
    return (await http.get<ApiResponse<Counts>>(`${BASE}/counts${qs({ channel })}`)).data
  },
  async get(id: string) {
    return (await http.get<ApiResponse<{ ticket: Ticket; messages: TicketMessage[] }>>(`${BASE}/tickets/${id}`)).data
  },
  async create(input: NewRequest) {
    return (await http.post<ApiResponse<Ticket>>(`${BASE}/tickets`, input)).data
  },
  async reply(id: string, input: { body: string; internal?: boolean; attachments?: TicketAttachment[] }) {
    return (await http.post<ApiResponse<{ ticket: Ticket; message: TicketMessage }>>(`${BASE}/tickets/${id}/replies`, input)).data
  },
  async update(id: string, patch: { status?: TicketStatus; priority?: TicketPriority; internal_notes?: string | null }) {
    return (await http.patch<ApiResponse<Ticket>>(`${BASE}/tickets/${id}`, patch)).data
  },
  async close(id: string) {
    return (await http.post<ApiResponse<Ticket>>(`${BASE}/tickets/${id}/close`, {})).data
  },
}
