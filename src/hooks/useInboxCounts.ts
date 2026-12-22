import { useQuery } from '@tanstack/react-query'
import { inboxService } from '@/services/inbox.service'
import { useAuthStore } from '@/stores/auth.store'

/** Unread numbers for the menu. Live events and page changes refresh it; the interval covers comments, which have no live event. */
export function useInboxCounts() {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  return useQuery({
    queryKey: ['inbox', 'counts'],
    queryFn: inboxService.counts,
    enabled: isAuthenticated,
    staleTime: 15_000,
    refetchInterval: 60_000,
    retry: false, // a viewer or a plan without these modules gets 403; the menu just shows no numbers
  })
}
