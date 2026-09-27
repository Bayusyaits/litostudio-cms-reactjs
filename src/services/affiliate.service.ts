// services/affiliate.service.ts
// CMS service for the tenant-facing affiliate module — partners, payouts,
// and the attributed-order audit view. Backend routes live at
// apps/backend/src/modules/affiliate/affiliate-admin.routes.ts, mounted at
// /api/v1/cms/affiliate/*. Org scoping happens server-side via
// req.user.org_id — this service never sends an org id from the client.
// Mirrors services/loyalty.service.ts's shape closely.
import { http } from '@litostudio/ui-cms'

export type AffiliatePartnerStatus = 'active' | 'inactive'

export interface AffiliatePartnerStats {
  code: string
  name: string | null
  commission_rate: number
  status: AffiliatePartnerStatus
  total_orders: number
  pending_commission: number
  approved_commission: number
  total_paid: number
  balance_due: number
}

export interface AffiliatePartner {
  id: string
  org_id: string
  email: string
  name: string | null
  code: string
  commission_rate: number
  status: AffiliatePartnerStatus
  created_at: string
  updated_at: string
}

export interface AffiliatePartnerListRow extends AffiliatePartner {
  stats: AffiliatePartnerStats
}

export type AffiliateReferralStatus = 'pending' | 'approved' | 'rejected'

export interface AffiliateReferral {
  id: string
  referred_email: string
  order_id: string | null
  order_amount: number
  commission_rate_applied: number
  commission_amount: number
  status: AffiliateReferralStatus
  note: string | null
  created_at: string
  approved_at: string | null
  affiliate_partners?: { code: string; email: string; name: string | null }
}

export interface AffiliatePayout {
  id: string
  partner_id: string
  amount: number
  note: string | null
  paid_at: string
  created_at: string
  affiliate_partners?: { code: string; email: string; name: string | null }
}

export interface AffiliatePartnerDetail extends AffiliatePartner {
  stats: AffiliatePartnerStats
  referrals: AffiliateReferral[]
  payouts: AffiliatePayout[]
}

export interface ListMeta {
  total: number
  page: number
  per_page: number
  total_pages: number
}

export interface AffiliatePartnersListResponse {
  success: boolean
  data: AffiliatePartnerListRow[]
  meta: ListMeta
}

export interface AffiliateReferralsListResponse {
  success: boolean
  data: AffiliateReferral[]
  meta: ListMeta
}

export interface AffiliatePayoutsListResponse {
  success: boolean
  data: AffiliatePayout[]
  meta: ListMeta
}

export interface CreatePartnerPayload {
  email: string
  name?: string
  commission_rate: number
}

export interface UpdatePartnerPayload {
  name?: string | null
  commission_rate?: number
  status?: AffiliatePartnerStatus
}

export interface CreatePayoutPayload {
  partner_id: string
  amount: number
  note?: string
  paid_at?: string
}

export interface AffiliateSettings {
  defaultCommissionRate: number
  cookieWindowDays: number
}

// Backend envelope is { success, message, traceID, code, data } (see
// apps/backend/src/shared/response.ts's sendOk) — same convention as
// loyalty.service.ts's Envelope<T>.
interface Envelope<T> {
  success: boolean
  message: string
  data: T
}

const BASE = '/api/v1/cms/affiliate'

export const affiliateService = {
  async listPartners(params: { search?: string; page?: number; per_page?: number }): Promise<AffiliatePartnersListResponse> {
    return http.get<AffiliatePartnersListResponse>(`${BASE}/partners`, { params })
  },

  async getPartner(id: string): Promise<Envelope<AffiliatePartnerDetail>> {
    return http.get<Envelope<AffiliatePartnerDetail>>(`${BASE}/partners/${id}`)
  },

  async createPartner(payload: CreatePartnerPayload): Promise<{ success: boolean; message: string; data: AffiliatePartner }> {
    return http.post(`${BASE}/partners`, payload)
  },

  async updatePartner(id: string, payload: UpdatePartnerPayload): Promise<Envelope<AffiliatePartner>> {
    return http.patch<Envelope<AffiliatePartner>>(`${BASE}/partners/${id}`, payload)
  },

  async listReferrals(params: { search?: string; status?: AffiliateReferralStatus; partner_id?: string; page?: number; per_page?: number }): Promise<AffiliateReferralsListResponse> {
    return http.get<AffiliateReferralsListResponse>(`${BASE}/referrals`, { params })
  },

  async listPayouts(params: { partner_id?: string; page?: number; per_page?: number }): Promise<AffiliatePayoutsListResponse> {
    return http.get<AffiliatePayoutsListResponse>(`${BASE}/payouts`, { params })
  },

  async createPayout(payload: CreatePayoutPayload): Promise<{ success: boolean; message: string; data: AffiliatePayout }> {
    return http.post(`${BASE}/payouts`, payload)
  },

  async getSettings(): Promise<Envelope<AffiliateSettings>> {
    return http.get<Envelope<AffiliateSettings>>(`${BASE}/settings`)
  },
}
