// Builds the PDF for the history list from the server's rows and totals (nothing is recalculated here).
import { buildTablePdf } from '@litostudio/ui-cms'
import type { AccountingList } from '@/services/accounting.service'
import { formatIdr } from '@/lib/utils'
import { TYPE_LABEL, TZ, wibDate } from './accounting.format'

export async function buildAccountingPdf(list: AccountingList, filterNote: string): Promise<Uint8Array> {
  const t = list.totals
  const meta = [`Period: ${list.from_date} to ${list.to_date} (Asia/Jakarta)`]
  if (filterNote) meta.push(`Filters: ${filterNote}`)
  const by = list.exported_by
  if (by) meta.push(`Exported by ${by.name}${by.staff_number ? ` (Staff ID ${by.staff_number})` : ''} on ${new Date().toLocaleString('id-ID', { timeZone: TZ })}`)
  return buildTablePdf({
    title: 'Accounting history',
    meta,
    summary: [
      ['Orders', String(t.orders)], ['Total sales', formatIdr(t.total_sales)], ['Income received', formatIdr(t.income_received)],
      ['Unpaid', formatIdr(t.unpaid_amount)], ['Refunds', formatIdr(t.refunds)], ['Net income', formatIdr(t.net_income)],
    ],
    columns: [
      { label: 'Date', width: 70 }, { label: 'Invoice', width: 85 }, { label: 'Customer', width: 90 }, { label: 'Type', width: 45 },
      { label: 'Items', width: 175 }, { label: 'Channel', width: 42 }, { label: 'Payment', width: 55 },
      { label: 'Total', width: 70, align: 'right' }, { label: 'Refunded', width: 60, align: 'right' }, { label: 'Net', width: 70, align: 'right' },
    ],
    rows: list.rows.map((r) => [
      wibDate(r.date), r.invoice, r.customer, TYPE_LABEL[r.type], r.items, r.channel,
      r.settlement === 'void' ? 'void' : r.payment_status,
      formatIdr(r.total), r.refunded ? formatIdr(r.refunded) : '-', r.net ? formatIdr(r.net) : '-',
    ]),
    totals: ['', '', '', '', `Counted: ${t.orders} orders`, '', '', formatIdr(t.total_sales), formatIdr(t.refunds), formatIdr(t.net_income)],
    footer: list.truncated
      ? 'Partial: only the newest 10,000 orders. Void orders are listed but not counted.'
      : 'Void (cancelled or expired) orders are listed but not counted.',
  })
}
