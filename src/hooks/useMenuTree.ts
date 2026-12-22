import { useQuery } from '@tanstack/react-query'
import { menuService } from '@/services/menu.service'

/** The sidebar menu, with what the plan locks. Shared by the sidebar, the locked-page gate and the header button. */
export function useMenuTree(siteId: string | undefined) {
  return useQuery({
    queryKey: ['cms', 'menu', siteId],
    queryFn: () => menuService.getTree(siteId!),
    enabled: !!siteId,
    staleTime: 5 * 60 * 1000,
  })
}

/** True when the plan includes the AI Assistant (its menu entry exists and is not locked). */
export function useAiAssistantAvailable(siteId: string | undefined): boolean {
  return !!useMenuTree(siteId).data?.flatMap((s) => s.children).some((n) => n.path === '/ai-assistant' && !n.locked)
}
