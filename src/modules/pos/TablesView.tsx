// Floor plan: free, being ordered (a draft has the table), or occupied (paid, until the cashier unlocks it).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Button, ConfirmDialog, getErrorMessage, posService, useToast } from '@litostudio/ui-cms'
import type { PosHold } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { usePosCart, type CartData } from './posCart'
import { saveDraft } from './posDraft'
import { usePos } from './usePos'
import { draftTables } from './tables'

const STYLE = {
  free: 'bg-[var(--cms-main-bg)] text-[var(--text-muted)] border-[var(--lito-border)]',
  ordering: 'bg-[var(--lito-gold)] text-black border-[var(--lito-gold)]',
  occupied: 'bg-[var(--lito-teal)] text-white border-[var(--lito-teal)]',
}
const LABEL = { free: 'Free', ordering: 'Ordering', occupied: 'Occupied' }

export default function TablesView() {
  const { siteId } = usePos()
  const toast = useToast()
  const qc = useQueryClient()
  const go = useNavigate()
  const [clearing, setClearing] = useState<string | null>(null)
  const settings = useQuery({ queryKey: ['pos', 'settings', siteId], queryFn: () => posService.settings(siteId) })
  const busy = useQuery({ queryKey: ['pos', 'tables', siteId], queryFn: () => posService.tables(siteId), refetchInterval: 15_000 })
  const holds = useQuery({ queryKey: ['pos', 'holds', siteId], queryFn: () => posService.holds(siteId), refetchInterval: 15_000 })
  const drafts = draftTables(holds.data ?? [])

  const unlock = useMutation({
    mutationFn: (table: string) => posService.unlockTable(siteId, table),
    onError: (e) => toast.show({ message: 'Could not unlock the table', description: getErrorMessage(e), variant: 'error' }),
    onSettled: () => { setClearing(null); void qc.invalidateQueries({ queryKey: ['pos', 'tables', siteId] }) },
  })

  /** Keeps the order in hand as a draft, then opens the table's. */
  async function open(table: string, hold: PosHold | undefined) {
    try {
      await saveDraft(siteId)
    } catch (e) {
      return toast.show({ message: 'The current order could not be saved', description: getErrorMessage(e), variant: 'error' })
    }
    const cart = usePosCart.getState()
    if (hold) cart.openBill(hold)
    else {
      cart.clear()
      usePosCart.getState().update({ table, fulfillment: 'dine_in' })
    }
    go('/pos')
  }

  const count = settings.data?.table_count ?? 0
  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4 font-body text-[var(--text-primary)]">
      <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] m-0">Floor plan</h1>
      {settings.data && count === 0 && <p className="text-sm text-[var(--text-muted)]">No tables yet. The owner can set the number of tables in Settings.</p>}
      <ul className="m-0 p-0 list-none grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))' }}>
        {Array.from({ length: count }, (_, i) => String(i + 1)).map((table) => {
          const taken = busy.data?.[table]
          const hold = drafts.get(table)
          const state = taken ? 'occupied' : hold ? 'ordering' : 'free'
          const order = (hold?.cart as Partial<CartData> | undefined)?.lines?.length
          return (
            <li key={table} className="flex flex-col items-center gap-2">
              <button type="button" aria-label={`Table ${table}, ${LABEL[state]}`}
                onClick={() => (taken ? setClearing(table) : void open(table, hold))}
                className={`w-20 h-20 rounded-xl border-2 text-xl font-semibold cursor-pointer ${STYLE[state]}`}>
                {table}
              </button>
              <span className="text-xs text-[var(--text-muted)] text-center">
                {taken ? `${taken.label} · ${formatIdr(taken.total)}` : hold ? `${order ?? 0} item${order === 1 ? '' : 's'}` : 'Free'}
              </span>
              {taken && <Button skin="cms" variant="secondary" size="sm" aria-label={`Unlock table ${table}`} onClick={() => setClearing(table)}>Unlock</Button>}
            </li>
          )
        })}
      </ul>
      <div className="flex gap-4 text-xs">
        {(Object.keys(LABEL) as (keyof typeof LABEL)[]).map((s) => (
          <span key={s} className="flex items-center gap-2"><span className={`w-4 h-4 rounded border ${STYLE[s]}`} />{LABEL[s]}</span>
        ))}
      </div>
      <ConfirmDialog open={!!clearing} title={`Unlock table ${clearing}?`} description="Do this when the guests have left. The sale stays in the history."
        confirmLabel="Unlock" onConfirm={() => unlock.mutate(clearing!)} onClose={() => setClearing(null)}
        variant="primary" closeIcon={<X className="w-4 h-4" aria-label="Close" />} />
    </div>
  )
}
