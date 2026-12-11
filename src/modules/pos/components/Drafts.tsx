// Orders not yet paid. They save themselves while being worked on.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { Button, getErrorMessage, posService, useToast } from '@litostudio/ui-cms'
import type { PosHold } from '@litostudio/ui-cms'
import { billItems, usePosCart } from '../posCart'
import { saveDraft } from '../posDraft'

export function Drafts({ siteId }: { siteId: string }) {
  const toast = useToast()
  const qc = useQueryClient()
  const go = useNavigate()
  const activeId = usePosCart((s) => s.bill?.id)
  const holds = useQuery({ queryKey: ['pos', 'holds', siteId], queryFn: () => posService.holds(siteId), refetchInterval: 15_000 })
  const refresh = () => void qc.invalidateQueries({ queryKey: ['pos', 'holds', siteId] })
  const fail = (message: string, e: unknown) => { toast.show({ message, description: getErrorMessage(e), variant: 'error' }) }

  const remove = useMutation({
    mutationFn: (id: string) => posService.removeHold(siteId, id),
    onSuccess: (_, id) => { if (usePosCart.getState().bill?.id === id) usePosCart.getState().clear() },
    onError: (e) => fail('Draft not removed', e),
    onSettled: refresh,
  })

  async function resume(hold: PosHold) {
    if (hold.id !== activeId) {
      try {
        // Whatever is in hand is kept first.
        await saveDraft(siteId)
      } catch (e) {
        return fail('The current order could not be saved', e)
      }
      if (!usePosCart.getState().openBill(hold)) return toast.show({ message: 'That draft could not be read', variant: 'error' })
      refresh()
    }
    go('/pos')
  }

  if (holds.isError) return <p className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(holds.error)}</p>
  if (holds.data?.length === 0) return <p className="font-body text-sm text-[var(--text-muted)]">No drafts. An order not yet paid appears here.</p>
  return (
    <ul className="m-0 p-0 list-none space-y-2">
      {holds.data?.map((h) => (
        <li key={h.id} className="cms-card p-3 flex items-center gap-3 font-body text-sm text-[var(--text-primary)]">
          <div className="flex-1 min-w-0">
            <div className="font-semibold truncate">{h.label}{h.id === activeId && <span className="font-normal text-[var(--text-muted)]"> · open now</span>}</div>
            <div className="text-xs text-[var(--text-muted)]">{billItems(h)} items · {new Date(h.updated_at).toLocaleString('id-ID')}</div>
          </div>
          <Button skin="cms" size="sm" aria-label={`Continue ${h.label}`} onClick={() => void resume(h)}>Continue</Button>
          <Button skin="cms" variant="ghost" size="icon" aria-label={`Delete ${h.label}`} disabled={remove.isPending} onClick={() => remove.mutate(h.id)}><Trash2 className="w-4 h-4" /></Button>
        </li>
      ))}
    </ul>
  )
}
