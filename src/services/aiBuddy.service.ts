// Client for the CMS buddy: the floating helper that explains the dashboard.
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'
import type { BuddyProductDraft, ContentFields } from '@/lib/buddyDraft'

export interface BuddyContentDraft { module: string; mode: 'new' | 'edit'; target_id?: string; fields: ContentFields }

export interface BuddyTurn { role: 'user' | 'assistant'; content: string }
export type AttachType = 'product' | 'order' | 'content' | 'profile'
export interface Attach { type: AttachType; id?: string }
export interface Attachable { type: AttachType; id: string; label: string; sub: string }
export interface BuddyStatus { active: boolean; has_own_key: boolean; trial_left: number | null }

export const aiBuddyService = {
  async status(orgId: string): Promise<BuddyStatus> {
    return (await http.get<ApiResponse<BuddyStatus>>(`/api/v1/cms/organizations/${orgId}/ai-assistant/buddy`)).data
  },
  async ask(orgId: string, body: { messages: BuddyTurn[]; path: string; attach?: Attach[]; files?: Array<{ name: string; mime: string; data: string }> }): Promise<{ reply: string; product_draft: BuddyProductDraft | null; content_draft: BuddyContentDraft | null; trial_left: number | null; clarify?: boolean; tokens?: number }> {
    return (await http.post<ApiResponse<{ reply: string; product_draft: BuddyProductDraft | null; content_draft: BuddyContentDraft | null; trial_left: number | null; clarify?: boolean; tokens?: number }>>(`/api/v1/cms/organizations/${orgId}/ai-assistant/buddy`, body)).data
  },
  async attachables(orgId: string, type: Exclude<AttachType, 'profile'>, q: string): Promise<Attachable[]> {
    return (await http.get<ApiResponse<Attachable[]>>(`/api/v1/cms/organizations/${orgId}/ai-assistant/buddy/attachables`, { params: { type, q } })).data
  },
}
