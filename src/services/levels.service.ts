// Client for GET /cms/levels/seller (this store's seller level).
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export interface LevelRow { metric: string; value: number | null; min?: number; max?: number; met: boolean }
export interface SellerLevel {
  tier: { key: string; label: string; rank: number; benefits: { text: string }[] }
  since: string
  metrics: Record<string, number | null>
  next: { key: string; label: string; progress: LevelRow[] } | null
  evaluated_at: string
}

export interface LevelBadge { kind: 'shopper' | 'seller' | 'affiliate' | 'points'; title: string; label: string }

export const levelsService = {
  async badges() { return (await http.get<ApiResponse<LevelBadge[]>>('/api/v1/cms/levels/badges')).data },
  async seller() { return (await http.get<ApiResponse<SellerLevel>>('/api/v1/cms/levels/seller')).data },
}
