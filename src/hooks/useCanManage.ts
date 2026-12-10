import { useAuthStore } from '@/stores/auth.store'
import { useOwnLists } from './useOwnLists'

/** Owners and admins on Business or higher may add, edit and delete categories, tags and brands (the API enforces the same). */
export function useCanManage(): boolean {
  const role = useAuthStore((s) => s.user?.org_role)
  const ownLists = useOwnLists()
  return ownLists && (role === 'owner' || role === 'admin')
}
