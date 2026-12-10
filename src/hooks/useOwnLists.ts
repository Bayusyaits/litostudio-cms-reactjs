import { useEntitlements } from '@litostudio/ui-cms'

/**
 * False when the plan (Free, Starter, Core or an unpaid one) does not include own categories, labels, tags and brands.
 * True while loading: the API refuses anyway, so paying customers see no flicker.
 */
export function useOwnLists(): boolean {
  return useEntitlements((e) => e.own_lists).data ?? true
}
