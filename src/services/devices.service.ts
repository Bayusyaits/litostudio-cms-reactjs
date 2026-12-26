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

export type FailedSignIn = Pick<SignIn, 'id' | 'created_at' | 'browser' | 'operating_system' | 'ip_address' | 'city' | 'region' | 'country_code' | 'country_name' | 'latitude' | 'longitude'>
  & { app: 'cms' | 'cms_superadmin' | 'android' | 'website'; blocked: boolean }

export const devicesService = {
  async failed(): Promise<FailedSignIn[]> {
    const res = await http.get<{ success: boolean; data: FailedSignIn[] }>('/api/v1/auth/failed-logins')
    return res.data
  },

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
