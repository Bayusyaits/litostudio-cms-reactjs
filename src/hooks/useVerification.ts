import { useQuery } from '@tanstack/react-query'
import { verificationService } from '@/services/verification.service'

/** Check-mark state for the business and the signed-in person. Cached; a failed call shows no check. */
export function useVerification() {
  return useQuery({ queryKey: ['verification'], queryFn: verificationService.status, staleTime: 5 * 60_000, retry: false })
}
