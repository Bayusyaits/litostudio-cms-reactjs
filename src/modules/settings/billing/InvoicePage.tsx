/**
 * InvoicePage — /settings/billing/invoices/:id — a printable invoice for one plan payment.
 * Layout follows a subscription receipt: issuer + invoice meta, bill-to, line items, subtotal / tax / total, payment info.
 * "Download PDF" uses the browser's print dialog (Save as PDF); only the invoice card is printed.
 * Source: GET /api/v1/cms/billing/payments/:id/invoice (admin/owner). Built from the stored payment, never recalculated.
 */
import { formatIdr } from '@/lib/utils'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, Printer } from 'lucide-react'
import { Button, planPaymentService } from '@litostudio/ui-cms'
import { STATUS } from './paymentStatus'

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }) : '—')

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex gap-3"><dt className="w-28 text-[#6b6560]">{label}</dt><dd>{children}</dd></div>
}

export default function InvoicePage() {
  const { id = '' } = useParams()
  // An invoice is built from the stored payment and doesn't change — no need to refetch on focus.
  const q = useQuery({ queryKey: ['plan-payment', 'invoice', id], queryFn: () => planPaymentService.getInvoice(id), enabled: !!id, staleTime: Infinity, refetchOnWindowFocus: false })
  const inv = q.data
  const paid = inv?.status === 'paid'

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--cms-main-bg)] px-6 py-8">
      {/* Print only the invoice card */}
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #invoice, #invoice * { visibility: visible !important; }
        #invoice { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; border: 0 !important; }
      }`}</style>
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/settings/billing?tab=payment" className="inline-flex items-center gap-1 font-body text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"><ChevronLeft size={14} />Back to billing</Link>
          {inv && <Button skin="cms" leftIcon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>Download PDF</Button>}
        </div>

        {q.isLoading && <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>}
        {q.isError && <p className="font-body text-sm text-[var(--sev-crit-fg)]">Could not load this invoice. Only owners and admins can view invoices.</p>}

        {inv && (
          <article id="invoice" className="cms-card p-10 bg-white text-[#111] space-y-8">
            <header className="flex flex-wrap items-start justify-between gap-6">
              <div>
                <h1 className="font-display text-3xl m-0">Invoice</h1>
                <dl className="mt-3 font-body text-sm space-y-0.5">
                  <Meta label="Invoice number"><span className="font-mono">{inv.invoice_number}</span></Meta>
                  <Meta label="Date issued">{date(inv.issued_at)}</Meta>
                  <Meta label={paid ? 'Date paid' : 'Pay before'}>{date(paid ? inv.paid_at : inv.due_at)}</Meta>
                  <Meta label="Status"><span className="font-semibold">{STATUS[inv.status].label}</span></Meta>
                </dl>
              </div>
              <div className="font-body text-sm text-right whitespace-pre-line">
                <div className="font-semibold">{inv.issuer.name}</div>
                {inv.issuer.address && <div>{inv.issuer.address}</div>}
                {inv.issuer.email && <div>{inv.issuer.email}</div>}
                {inv.issuer.tax_id && <div>NPWP {inv.issuer.tax_id}</div>}
              </div>
            </header>

            <section className="font-body text-sm">
              <div className="text-[#6b6560] mb-1">Bill to</div>
              <div className="font-semibold">{inv.bill_to.name}</div>
              {inv.bill_to.email && <div>{inv.bill_to.email}</div>}
              {inv.bill_to.tax_id && <div>NPWP {inv.bill_to.tax_id}</div>}
            </section>

            <section>
              <h2 className="font-body text-2xl font-semibold m-0 mb-3">{formatIdr(inv.total)} {paid ? `paid on ${date(inv.paid_at)}` : `due by ${date(inv.due_at)}`}</h2>
              <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left font-body text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-[#6b6560] border-b border-[#ddd]">
                    <th className="py-2 font-semibold">Description</th><th className="py-2 text-right font-semibold">Qty</th>
                    <th className="py-2 text-right font-semibold">Unit price</th><th className="py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.lines.map((l, i) => (
                    <tr key={i} className="border-b border-[#eee] align-top">
                      <td className="py-3">
                        <div className="font-semibold">{l.description}</div>
                        {l.detail && <div className="text-xs text-[#6b6560]">{l.detail}</div>}
                        {!!inv.included_addons.length && <div className="text-xs text-[#6b6560] mt-1">Add-ons included: {inv.included_addons.join(', ')}</div>}
                      </td>
                      <td className="py-3 text-right">{l.quantity}</td>
                      <td className="py-3 text-right">{formatIdr(l.unit_amount)}</td>
                      <td className="py-3 text-right">{formatIdr(l.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <dl className="mt-4 ml-auto w-full max-w-xs font-body text-sm space-y-1">
                <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatIdr(inv.subtotal)}</dd></div>
                {inv.tax && <div className="flex justify-between"><dt>{inv.tax.label} on {formatIdr(inv.subtotal)}</dt><dd>{formatIdr(inv.tax.amount)}</dd></div>}
                {inv.unique_code > 0 && <div className="flex justify-between"><dt>Transfer unique code</dt><dd>{formatIdr(inv.unique_code)}</dd></div>}
                <div className="flex justify-between font-semibold border-t border-[#ddd] pt-2 text-base"><dt>Total</dt><dd>{formatIdr(inv.total)}</dd></div>
              </dl>
            </section>

            <footer className="font-body text-xs text-[#6b6560] border-t border-[#eee] pt-4">
              Payment method: {inv.payment_method} · Billing: {inv.billing_period} · Currency: {inv.currency}.
              {inv.tax ? '' : ' Issued without tax.'}
            </footer>
          </article>
        )}
      </div>
    </div>
  )
}
