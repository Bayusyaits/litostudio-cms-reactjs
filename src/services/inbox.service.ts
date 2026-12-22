// Client for apps/backend/src/modules/inbox/inbox.cms.routes.ts (the red numbers on the menu).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export interface InboxCounts { support: number; chat: number; comments: number; messages: number }

export const inboxService = {
  async counts() { return (await http.get<ApiResponse<InboxCounts>>('/api/v1/cms/inbox/counts')).data },
}
