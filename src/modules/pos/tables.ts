import type { PosHold } from '@litostudio/ui-cms'
import type { CartData } from './posCart'

/** Table number → the draft that is ordering for it. */
export function draftTables(holds: PosHold[], except?: string): Map<string, PosHold> {
  return new Map(holds.flatMap((h) => {
    const cart = h.cart as Partial<CartData> | null
    const table = cart?.fulfillment === 'dine_in' ? cart.table?.trim() : undefined
    return table && h.id !== except ? [[table, h] as const] : []
  }))
}
