import { useOutletContext } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth.store'

/** The website of the till, and what this person may do on it (the server checks again). */
export function usePos() {
  const site = useOutletContext<{ siteId: string; siteName: string }>()
  const role = useAuthStore((s) => s.user?.org_role)
  return { ...site, isManager: role === 'owner' || role === 'admin', isOwner: role === 'owner' }
}
