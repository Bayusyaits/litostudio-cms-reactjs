import { describe, expect, it, vi } from 'vitest'

const built = vi.hoisted(() => ({ input: null as null | { details?: Array<[string, string]>; letterhead?: { name: string; lines?: string[] } } }))
vi.mock('@litostudio/ui-cms', () => ({ formatDateTime: (v: string | Date | null | undefined) => (v ? new Date(v).toISOString().slice(0, 10) : ''), buildTablePdf: async (i: NonNullable<typeof built.input>) => { built.input = i; return new Uint8Array() } }))

import { buildAccountingPdf } from '../accountingPdf'
import type { AccountingList } from '@/services/accounting.service'

const list = (exported_by?: AccountingList['exported_by']): AccountingList => ({
  rows: [], total: 0, page: 1, page_size: 25, from_date: '2026-12-01', to_date: '2026-12-31', truncated: false, exported_by,
  totals: { orders: 0, total_sales: 0, income_received: 0, paid_orders: 0, unpaid_amount: 0, unpaid_orders: 0, refunds: 0, net_income: 0, adjustments: 0, by_type: [], by_channel: [] },
})

describe('accounting PDF', () => {
  const exportedBy = () => built.input!.details!.find(([l]) => l === 'Exported by')?.[1]

  it('names the staff who downloaded it, with the staff ID number when there is one', async () => {
    await buildAccountingPdf(list({ name: 'Rina Staff', staff_number: 'STF-007' }), '')
    expect(exportedBy()).toBe('Rina Staff (Staff ID STF-007)')
    await buildAccountingPdf(list({ name: 'Rina Staff', staff_number: null }), '')
    expect(exportedBy()).toBe('Rina Staff')
    await buildAccountingPdf(list(), '')
    expect(exportedBy()).toBeUndefined()
  })

  it('puts the shop and the logged-in user on the letterhead, without empty lines', async () => {
    await buildAccountingPdf({ ...list(), issuer: { name: 'Lito Studio', address: 'Jl. Merdeka 1, Bandung', phone: null, email: 'rina@lito.id', logo_url: null } }, '')
    expect(built.input!.letterhead).toMatchObject({ name: 'Lito Studio', lines: ['Jl. Merdeka 1, Bandung', 'rina@lito.id'] })
    await buildAccountingPdf(list(), '')
    expect(built.input!.letterhead).toBeUndefined()
  })
})
