// apps/cms/src/services/devices.service.ts
// /senior-security Stage 2 — self-service device management.
// Backed by apps/backend/src/modules/auth/interface/auth.devices.routes.ts.
import { http } from '@litostudio/ui-cms'

const BASE = '/api/v1/auth/devices'

export interface TrustedDevice {
  id: string
  device_name: string | null
  device_type: string | null
  browser: string | null
  operating_system: string | null
  first_seen_at: string
  last_seen_at: string
  trusted_at: string | null
  is_current: boolean
}

export interface SignIn {
  id: string
  created_at: string
  last_active: string
  revoked_at: string | null
  expires_at: string
  browser: string | null
  operating_system: string | null
  device_type: string | null
  ip_address: string | null
  city: string | null
  region: string | null
  country_code: string | null
  country_name: string | null
  latitude: number | null
  longitude: number | null
}

export const devicesService = {
  async history(): Promise<SignIn[]> {
    const res = await http.get<{ success: boolean; data: SignIn[] }>(`${BASE}/history`)
    return res.data
  },

  async list(): Promise<TrustedDevice[]> {
    const res = await http.get<{ success: boolean; data: TrustedDevice[] }>(BASE)
    return res.data
  },

  async trust(id: string): Promise<void> {
    await http.post(`${BASE}/${id}/trust`, {})
  },

  async remove(id: string): Promise<void> {
    await http.delete(`${BASE}/${id}`)
  },
}
