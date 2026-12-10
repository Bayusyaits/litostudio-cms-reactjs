// Tenant CMS two-factor status + organization policy (apps/backend auth.twofactor.routes.ts).
// Enrol / challenge / verify themselves live in mfa.service.ts.
import { http } from '@litostudio/ui-cms'

const BASE = '/api/v1/cms/security/two-factor'

export interface TwoFactorStatus {
  enabled: boolean
  session_verified: boolean
  org_requires_2fa: boolean
  can_manage_policy: boolean
}
export interface TwoFactorMember {
  user_id: string
  email: string | null
  full_name: string | null
  role: string
  status: string
  two_factor_enabled: boolean
}

export const twoFactorService = {
  status: () => http.get<{ data: TwoFactorStatus }>(`${BASE}/status`).then((r) => r.data),
  disableMine: () => http.delete<{ data: { enabled: false } }>(`${BASE}/me`),
  setPolicy: (require2fa: boolean) => http.put<{ data: { require_2fa: boolean } }>(`${BASE}/policy`, { require_2fa: require2fa }),
  members: () => http.get<{ data: TwoFactorMember[] }>(`${BASE}/members`).then((r) => r.data),
  resetMember: (userId: string) => http.delete<{ data: { reset: true } }>(`${BASE}/members/${userId}`),
}
