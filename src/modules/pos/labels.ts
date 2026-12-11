import type { PosBusinessType, PosFulfillment, PosPaymentMethod } from '@litostudio/ui-cms'

export const FULFILLMENT_LABELS: Record<PosFulfillment, string> = {
  dine_in: 'Dine in', walk_in: 'In store', takeaway: 'Take away', pickup: 'Pick up', delivery: 'Delivery',
}
export const PAYMENT_LABELS: Record<PosPaymentMethod, string> = { cash: 'Cash', card: 'Card machine', transfer: 'Bank transfer', qris: 'QRIS' }
export const BUSINESS_LABELS: Record<PosBusinessType, string> = { fnb: 'Food & Beverage', retail: 'Retail', services: 'Services', other: 'Other' }
