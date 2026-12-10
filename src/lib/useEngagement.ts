import { useQuery } from '@tanstack/react-query'
import { getEngagement, useWebsiteStore, type EngagementRow } from '@litostudio/ui-cms'

const REFRESH_MS = 10_000

/** Customer counts for the rows on screen, refreshed while the page is open. Undefined hides the columns. */
export function useEngagement(kind: 'products' | 'promotions' | 'campaigns', ids: string[]): Map<string, EngagementRow> | undefined {
  const { activeSite } = useWebsiteStore()
  const { data } = useQuery({
    queryKey: ['engagement', kind, activeSite?.id, ids],
    queryFn: () => getEngagement(kind, activeSite!.id, ids),
    enabled: !!activeSite && ids.length > 0,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
    placeholderData: (previous) => previous,
  })
  return data?.enabled ? new Map(data.rows.map((row) => [row.id, row])) : undefined
}
