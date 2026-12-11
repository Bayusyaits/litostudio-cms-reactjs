// The order being worked on saves itself as an open bill (a draft), so starting another never loses it.
import { posService } from '@litostudio/ui-cms'
import { billLabel, cartData, unsaved, usePosCart } from './posCart'

let queue: Promise<void> = Promise.resolve()

async function save(siteId: string) {
  const state = usePosCart.getState()
  if (state.siteId !== siteId) return
  const { bill, draftKey, saleId } = state
  const stillHere = () => usePosCart.getState().draftKey === draftKey
  if (!state.lines.length) {
    if (!bill) return
    await posService.removeHold(siteId, bill.id)
    if (stillHere()) usePosCart.setState({ bill: null })
    return
  }
  if (!unsaved(state)) return
  const data = cartData(state)
  const saved = bill
    ? await posService.updateHold(siteId, bill.id, billLabel(data), data, bill.updated_at)
    : await posService.hold(siteId, billLabel(data), data)
  if (stillHere()) usePosCart.setState({ bill: { id: saved.id, updated_at: saved.updated_at, saleId } })
}

/** One save at a time, in order; the promise fails when this save did. */
export function saveDraft(siteId: string): Promise<void> {
  const next = queue.then(() => save(siteId))
  queue = next.catch(() => {})
  return next
}

/** Throws the current order away, draft included. */
export async function discardDraft(siteId: string) {
  await queue
  const { bill, clear } = usePosCart.getState()
  clear()
  if (bill) await posService.removeHold(siteId, bill.id)
}
