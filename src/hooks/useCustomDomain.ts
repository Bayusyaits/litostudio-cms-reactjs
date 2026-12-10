import { useEntitlements } from '@litostudio/ui-cms'

/** False on Free and Starter. True while loading: the API refuses anyway. */
export function useCustomDomain(): boolean {
  return useEntitlements((e) => e.custom_domain).data ?? true
}
