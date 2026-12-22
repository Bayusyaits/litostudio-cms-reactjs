// Client for the CMS buddy: the floating helper that explains the dashboard.
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export interface BuddyTurn { role: 'user' | 'assistant'; content: string }
export interface BuddyStatus { active: boolean; has_own_key: boolean; trial_left: number | null }

export const aiBuddyService = {
  async status(orgId: string): Promise<BuddyStatus> {
    return (await http.get<ApiResponse<BuddyStatus>>(`/cms/organizations/${orgId}/ai-assistant/buddy`)).data
  },
  async ask(orgId: string, body: { messages: BuddyTurn[]; path: string }): Promise<{ reply: string }> {
    return (await http.post<ApiResponse<{ reply: string }>>(`/cms/organizations/${orgId}/ai-assistant/buddy`, body)).data
  },
}
