// Builds the report PDF for the history list from the server's rows and totals (nothing is recalculated here).
// Letterhead layout: the shop's name, address, phone, logo and the logged-in user's email come from the server (`issuer`).
import { buildTablePdf, formatDateTime } from '@litostudio/ui-cms'
import type { Letterhead } from '@litostudio/ui-cms'
import type { AccountingList } from '@/services/accounting.service'
import { formatIdr } from '@/lib/utils'
import { TYPE_LABEL, wibDate } from './accounting.format'

/** PNG or JPEG logo bytes, or undefined when it cannot be fetched (CORS, wrong type, offline): the name is printed instead. */
async function loadLogo(url: string | null | undefined): Promise<Letterhead['logo']> {
  if (!url) return undefined
  try {
    const res = await fetch(url)
    const type = res.headers.get('content-type') ?? ''
    if (!res.ok || !/image\/(png|jpe?g)/.test(type)) return undefined
    return { bytes: new Uint8Array(await res.arrayBuffer()), kind: type.includes('png') ? 'png' : 'jpg' }
  } catch { return undefined }
}

export async function buildAccountingPdf(list: AccountingList, filterNote: string): Promise<Uint8Array> {
  const t = list.totals
  const at = formatDateTime(new Date())
  const by = list.exported_by
  const details: Array<[string, string]> = [['Period', `${list.from_date} to ${list.to_date} (Asia/Jakarta)`]]
  if (filterNote) details.push(['Filters', filterNote])
  if (by) details.push(['Exported by', `${by.name}${by.staff_number ? ` (Staff ID ${by.staff_number})` : ''}`])
  details.push(['Date', at])

  const i = list.issuer
  const letterhead: Letterhead | undefined = i
    ? { name: i.name, lines: [i.address, i.phone, i.email].filter((l): l is string => !!l), logo: await loadLogo(i.logo_url) }
    : undefined

  return buildTablePdf({
    title: 'Accounting history',
    ref: `${list.from_date} - ${list.to_date}`,
    details,
    letterhead,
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
