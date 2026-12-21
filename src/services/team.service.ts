import { http, withIdempotencyKey } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'
import type { OrgRole } from '@litostudio/ui-cms'

export interface TeamMember {
  id: string
  user_id: string
  org_id: string
  role: OrgRole
  email: string
  full_name: string | null
  avatar_url: string | null
  joined_at: string
  status: 'active' | 'invited' | 'suspended'
  /** Printed on POS receipts and export files. */
  staff_number?: string | null
  // Index signature — lets this satisfy EnterpriseDataTable's
  // `T extends Record<string, unknown>` generic constraint (an `interface`
  // without one isn't structurally assignable to a Record type, even though
  // every declared property already is). Same convention as
  // apps/cms-superadmin/src/types/api.types.ts's SAOrganization/SAUser.
  [key: string]: unknown
}

export interface InvitePayload {
  email: string
  role: OrgRole
}

const BASE = '/api/v1/cms/organizations'

export const teamService = {
  async getMembers(_params?: { page?: number; limit?: number; search?: string }) {
    const data = await http.get<ApiResponse<TeamMember[]>>(`${BASE}/members`)
    return data
  },

  /** Idempotency-keyed per invited email — dedupes a double-click/retry for
   *  the same invite without blocking legitimately inviting someone else. */
  async invite(payload: InvitePayload) {
    return withIdempotencyKey(`invite-member:${payload.email.toLowerCase()}`, async (headers) => {
      const data = await http.post<ApiResponse<{ message: string }>>(`${BASE}/invites`, payload, { headers })
      return data.data
    })
  },

  async updateRole(userId: string, role: OrgRole) {
    const data = await http.patch<ApiResponse<TeamMember>>(`${BASE}/members/${userId}/role`, { role })
    return data.data
  },

  /** An empty value clears it. */
  async setStaffNumber(userId: string, staffNumber: string) {
    const data = await http.patch<ApiResponse<{ staff_number: string | null }>>(`${BASE}/members/${userId}/staff-number`, { staff_number: staffNumber.trim() || null })
    return data.data
  },

  async remove(userId: string) {
    await http.delete(`${BASE}/members/${userId}`)
  },
}
