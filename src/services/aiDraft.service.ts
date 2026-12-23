// Client for POST /cms/organizations/:orgId/ai-assistant/draft (the AI writes a draft; nothing is saved).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type DraftValue = string | number | string[]
export type Draft = Record<string, DraftValue>
export interface DraftTurn { role: 'user' | 'assistant'; content: string }
export interface DraftAnswer { reply: string; draft: Draft | null }

export const aiDraftService = {
  async draft(orgId: string, body: { module: string; locale: string; messages: DraftTurn[]; current: Record<string, string> }): Promise<DraftAnswer> {
    return (await http.post<ApiResponse<DraftAnswer>>(`/api/v1/cms/organizations/${orgId}/ai-assistant/draft`, body)).data
  },
}
