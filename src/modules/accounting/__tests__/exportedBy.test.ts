import { describe, expect, it, vi } from 'vitest'

const built = vi.hoisted(() => ({ input: null as null | { meta?: string[] } }))
vi.mock('@litostudio/ui-cms', () => ({ buildTablePdf: async (i: { meta?: string[] }) => { built.input = i; return new Uint8Array() } }))

import { buildAccountingPdf } from '../accountingPdf'
import type { AccountingList } from '@/services/accounting.service'

const list = (exported_by?: AccountingList['exported_by']): AccountingList => ({
  rows: [], total: 0, page: 1, page_size: 25, from_date: '2026-12-01', to_date: '2026-12-31', truncated: false, exported_by,
  totals: { orders: 0, total_sales: 0, income_received: 0, paid_orders: 0, unpaid_amount: 0, unpaid_orders: 0, refunds: 0, net_income: 0, adjustments: 0, by_type: [], by_channel: [] },
})

describe('accounting PDF', () => {
  it('names the staff who downloaded it, with the staff ID number when there is one', async () => {
    await buildAccountingPdf(list({ name: 'Rina Staff', staff_number: 'STF-007' }), '')
    expect(built.input!.meta!.some((l) => /^Exported by Rina Staff \(Staff ID STF-007\) on /.test(l))).toBe(true)
    await buildAccountingPdf(list({ name: 'Rina Staff', staff_number: null }), '')
    expect(built.input!.meta!.some((l) => /^Exported by Rina Staff on /.test(l))).toBe(true)
    await buildAccountingPdf(list(), '')
    expect(built.input!.meta!.some((l) => l.startsWith('Exported by'))).toBe(false)
  })
})
