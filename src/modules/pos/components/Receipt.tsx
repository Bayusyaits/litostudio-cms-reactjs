// Printable receipt for 58mm or 80mm paper. Only the receipt itself is printed.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Download } from 'lucide-react'
import { Button, buildReceiptPdf, getErrorMessage, useToast } from '@litostudio/ui-cms'
import type { PosSale, PosSettings, ReceiptPdfLine } from '@litostudio/ui-cms'
import { downloadBlob, formatIdr } from '@/lib/utils'
import { code39 } from '../barcode'
import { FULFILLMENT_LABELS, PAYMENT_LABELS } from '../labels'

/** A label and an amount joined by a dotted leader. */
const line = (a: string, b: string, strong = false) => (
  <div className={`flex items-baseline gap-1 ${strong ? 'font-bold text-sm' : ''}`}>
    <span>{a}</span><span className="flex-1 border-b border-dotted border-current opacity-50" /><span className="whitespace-nowrap">{b}</span>
  </div>
)
const rule = <hr className="border-0 border-t border-dashed border-current my-2" />

function Barcode({ value }: { value: string }) {
  const { bars, width } = code39(value)
  return (
    <svg className="w-full h-10 mt-2" viewBox={`0 0 ${width} 40`} preserveAspectRatio="none" role="img" aria-label={`Barcode ${value}`}>
      {bars.map(([x, w]) => <rect key={x} x={x} y={0} width={w} height={40} fill="currentColor" />)}
    </svg>
  )
}

/** 3273010101900001 -> 3273********0001: the paper can be read by anyone, the full number stays in the sale record. */
const maskNik = (nik?: string) => (nik && nik.length > 8 ? `${nik.slice(0, 4)}${'*'.repeat(nik.length - 8)}${nik.slice(-4)}` : nik)

export function Receipt({ sale, siteName, settings }: { sale: PosSale; siteName: string; settings: PosSettings | undefined }) {
  const m = sale.metadata
  const width = settings?.paper_width ?? 80
  const money = (n: number | undefined) => formatIdr(Number(n ?? 0))
  const discounts = [['Offers', m.offer_discount], ['Promo', m.promo_discount], ['Bundle', m.bundle_discount], ['Discount', m.manual_discount]] as const
  const number = m.receipt_no ?? sale.id.slice(0, 8).toUpperCase()
  const info = [
    ['Receipt', number],
    ['Cashier', m.served_by ?? m.cashier_email],
    ['Staff ID', m.staff_number],
    ['Date', new Date(sale.created_at).toLocaleString('id-ID')],
    ['Client', sale.customer_name],
    ['Phone', sale.customer_phone],
    ['NIK', maskNik(m.customer_nik)],
    ['Order', m.fulfillment && `${FULFILLMENT_LABELS[m.fulfillment]}${m.table ? ` · Table ${m.table}` : ''}`],
  ]

  const toast = useToast()
  const [saving, setSaving] = useState(false)
  /** The same receipt as a PDF, named after the cashier who made the sale. */
  async function download() {
    setSaving(true)
    try {
      const lines: ReceiptPdfLine[] = [
        { kind: 'text', text: 'RECEIPT', bold: true, align: 'center' },
        { kind: 'text', text: siteName, bold: true, align: 'center' },
        ...(m.store ? [{ kind: 'text', text: m.store.address, align: 'center' } as const, ...(m.store.phone ? [{ kind: 'text', text: `Tel. ${m.store.phone}`, align: 'center' } as const] : [])] : []),
        ...(settings?.receipt_header ? [{ kind: 'text', text: settings.receipt_header, align: 'center' } as const] : []),
        { kind: 'rule' },
        ...info.filter(([, v]) => !!v).map(([label, value]) => ({ kind: 'text', text: `${label}: ${value}` } as const)),
        { kind: 'rule' },
        ...sale.order_items.flatMap((i, n): ReceiptPdfLine[] => [
          { kind: 'text', text: `${n + 1}. ${i.name}` },
          { kind: 'pair', left: `${i.quantity} x ${money(i.unit_price)}`, right: money(i.total_price) },
        ]),
        { kind: 'rule' },
        { kind: 'pair', left: 'Subtotal', right: money(sale.subtotal) },
        ...discounts.filter(([, v]) => !!v).map(([label, v]): ReceiptPdfLine => ({ kind: 'pair', left: label, right: `- ${money(v)}` })),
        ...(m.service_charge ? [{ kind: 'pair', left: `Service ${m.service_rate}%`, right: money(m.service_charge) } as const] : []),
        ...(Number(sale.tax_amount) > 0 ? [{ kind: 'pair', left: m.tax_inclusive ? `Includes tax ${m.tax_rate}%` : `Tax ${m.tax_rate}%`, right: money(sale.tax_amount) } as const] : []),
        ...(Number(sale.shipping_cost) > 0 ? [{ kind: 'pair', left: 'Delivery', right: money(sale.shipping_cost!) } as const] : []),
        { kind: 'pair', left: 'Total', right: money(sale.total_amount), bold: true },
        ...(m.payments ?? []).map((p): ReceiptPdfLine => ({ kind: 'pair', left: PAYMENT_LABELS[p.method], right: money(p.amount) })),
        ...(m.change ? [{ kind: 'pair', left: 'Change', right: money(m.change) } as const] : []),
        ...(settings?.receipt_footer ? [{ kind: 'text', text: settings.receipt_footer, bold: true, align: 'center' } as const] : []),
        { kind: 'text', text: number, align: 'center' },
      ]
      const bytes = await buildReceiptPdf(lines, width === 58 ? 58 : 80)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `receipt-${number}.pdf`)
    } catch (err) {
      toast.show({ message: 'Could not build the PDF', description: getErrorMessage(err), variant: 'error' })
    } finally { setSaving(false) }
  }

  const paper = (
    <>
        <div className="text-center font-bold text-lg tracking-widest">RECEIPT</div>
        <div className="text-center font-semibold text-sm">{siteName}</div>
        {m.store && (
          <div className="text-center">
            {m.store.name !== siteName && <div className="font-semibold">{m.store.name}</div>}
            <div>{m.store.address}</div>
            {m.store.phone && <div>Tel. {m.store.phone}</div>}
          </div>
        )}
        {settings?.receipt_header && <div className="text-center whitespace-pre-line">{settings.receipt_header}</div>}
        {sale.status === 'refunded' && <div className="text-center font-bold">REFUNDED</div>}
        {rule}
        {info.map(([label, value]) => !!value && <div key={label} className="flex gap-1"><span className="w-16 shrink-0">{label}</span><span>: {value}</span></div>)}
        {rule}
        {sale.order_items.map((i, n) => (
          <div key={n}>
            <div>{n + 1}. {i.name}</div>
            {i.metadata?.booking && <div className="pl-3">{[i.metadata.booking.date, i.metadata.booking.time, i.metadata.booking.technician].filter(Boolean).join(' ')}</div>}
            {i.metadata?.note && <div className="pl-3">* {i.metadata.note}</div>}
            {line(`${i.quantity} × ${money(i.unit_price)}`, money(i.total_price))}
          </div>
        ))}
        {rule}
        {line('Subtotal', money(sale.subtotal))}
        {discounts.map(([label, value]) => !!value && <div key={label}>{line(label, `- ${money(value)}`)}</div>)}
        {!!m.service_charge && line(`Service ${m.service_rate}%`, money(m.service_charge))}
        {Number(sale.tax_amount) > 0 && line(m.tax_inclusive ? `Includes tax ${m.tax_rate}%` : `Tax ${m.tax_rate}%`, money(sale.tax_amount))}
        {Number(sale.shipping_cost) > 0 && line(`Delivery${sale.shipping_courier ? ` (${sale.shipping_courier.toUpperCase()})` : ''}`, money(sale.shipping_cost!))}
        {line('Total', money(sale.total_amount), true)}
        {m.payments?.map((p, n) => <div key={n}>{line(PAYMENT_LABELS[p.method], money(p.amount))}</div>)}
        {!!m.change && line('Change', money(m.change))}
        {settings?.receipt_footer && <div className="text-center font-semibold whitespace-pre-line pt-2">{settings.receipt_footer}</div>}
        <Barcode value={number} />
        <div className="text-center tracking-widest">{number}</div>
    </>
  )

  return (
    <>
      <div className="cms-card p-4 w-full mx-auto font-mono text-xs space-y-1 text-[var(--text-primary)]" style={{ maxWidth: width === 58 ? 240 : 320 }}>{paper}</div>
      <div className="mx-auto mt-2 flex justify-center">
        <Button skin="cms" variant="secondary" size="sm" loading={saving} onClick={download} leftIcon={<Download className="w-4 h-4" />}>Download PDF</Button>
      </div>
      {/* The printed copy sits directly in <body>, so nothing of the CMS layout can clip it or add pages. */}
      {createPortal(
        <div className="pos-print font-mono text-xs space-y-1">
          <style>{`.pos-print { display: none }
            @media print {
              @page { size: ${width}mm auto; margin: 0 }
              body > *:not(.pos-print) { display: none !important }
              .pos-print { display: block; width: ${width}mm; padding: 2mm; color: #000; background: #fff }
            }`}</style>
          {paper}
        </div>,
        document.body,
      )}
    </>
  )
}
