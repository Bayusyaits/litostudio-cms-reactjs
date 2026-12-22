// Saves one edited cell of a list row. Patches the cached list instead of refetching, so the row stays where it is
// (the list is sorted by "updated", and a refetch would jump the row to the top while the person is still editing).
import { useCallback, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getErrorMessage, useToast } from '@litostudio/ui-cms'

/** `save` sends the change; `patchList` maps the cached rows (return the same row when it is not the edited one). */
export function useInlineRowSave<R extends { id: string }>(queryRoot: readonly unknown[], noun: string) {
  const qc = useQueryClient()
  const toast = useToast()
  // Read at call time, so the callback below keeps one identity and the table is not rebuilt on every render.
  const live = useRef({ queryRoot, toast })
  live.current = { queryRoot, toast }

  return useCallback(async (save: () => Promise<unknown>, patchRow: (row: R) => R, rowId: string) => {
    try {
      await save()
    } catch (err) {
      live.current.toast.show({ message: `Could not save ${noun}`, description: getErrorMessage(err), variant: 'error' })
      throw err
    }
    qc.setQueriesData({ queryKey: live.current.queryRoot }, (old: unknown) => {
      const o = old as { data?: R[] } | undefined
      return o?.data ? { ...o, data: o.data.map((r) => (r.id === rowId ? patchRow(r) : r)) } : old
    })
  }, [qc, noun])
}
