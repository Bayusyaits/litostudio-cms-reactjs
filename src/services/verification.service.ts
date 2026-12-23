// Client for apps/backend/src/modules/verification (business and owner identity checks).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type VerificationKind = 'business' | 'identity'
export type VerificationState = 'pending' | 'verified' | 'rejected'
export interface VerificationView {
  id: string | null; status: VerificationState; verified_at: string | null; submitted_at: string | null
  reviewed_at: string | null; reject_reason: string | null; data: Record<string, string> | null
}
export interface VerificationStatus { business: VerificationView | null; identity: VerificationView | null }

export const verificationService = {
  async status() { return (await http.get<ApiResponse<VerificationStatus>>('/api/v1/cms/verification')).data },
  async submit(kind: VerificationKind, body: Record<string, string>) { await http.post(`/api/v1/cms/verification/${kind}`, body) },
}
