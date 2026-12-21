// Past sales of this website's till, with receipt reprint and full refund (admin).
import { useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, X } from 'lucide-react'
import { Button, ConfirmDialog, EnterpriseDataTable, Modal, getErrorMessage, posService, useToast, Select } from '@litostudio/ui-cms'
import type { PosSale, PosSaleRow } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { shippingOriginsService } from '@/services/shipping-origins.service'
import { useNavigate } from 'react-router-dom'
import { Drafts } from './components/Drafts'
import { Receipt } from './components/Receipt'
import { reorderLines, usePosCart } from './posCart'
import { saveDraft } from './posDraft'
import { usePos } from './usePos'

type Row = PosSaleRow & Record<string, unknown>
const LIMIT = 20

export default function HistoryView() {
  const { siteId, siteName, isManager } = usePos()
  const toast = useToast()
  const qc = useQueryClient()
  const [filter, setFilter] = useState({ q: '', status: '' as '' | 'completed' | 'refunded', store_id: '', from: '', to: '' })
  const [offset, setOffset] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [refunding, setRefunding] = useState(false)
  const go = useNavigate()
  const [tab, setTab] = useState<'sales' | 'drafts'>('sales')
  const catalog = useQuery({ queryKey: ['pos', 'catalog', siteId], queryFn: () => posService.catalog(siteId) })

  /** A new order with the same items and customer, priced as of today. */
  async function buyAgain(past: PosSale) {
    if (!catalog.data) return
    try {
      await saveDraft(siteId)
    } catch (e) {
      return toast.show({ message: 'The current order could not be saved', description: getErrorMessage(e), variant: 'error' })
    }
    const { lines, skipped } = reorderLines(past.order_items, catalog.data.products)
    if (!lines.length) return toast.show({ message: 'None of these items can be sold again', variant: 'error' })
    const cart = usePosCart.getState()
    cart.clear()
    usePosCart.getState().update({
      lines,
      customer: { name: past.customer_name ?? '', email: past.customer_email ?? '', phone: past.customer_phone ?? '', points: null },
    })
    if (skipped.length) toast.show({ message: 'Some items were left out', description: skipped.join(', '), variant: 'error' })
    go('/pos')
  }

  const change = (patch: Partial<typeof filter>) => { setFilter((f) => ({ ...f, ...patch })); setOffset(0) }

  const stores = useQuery({ queryKey: ['pos', 'stores', siteId], queryFn: () => shippingOriginsService.getList(siteId) })
  const shops = stores.data ?? []

  const sales = useQuery({
    queryKey: ['pos', 'sales', siteId, filter, offset],
    queryFn: () => posService.sales(siteId, { ...filter, status: filter.status || undefined, store_id: filter.store_id || undefined, page: offset / LIMIT + 1, per_page: LIMIT }),
    placeholderData: keepPreviousData,
  })
  const sale = useQuery({ queryKey: ['pos', 'sale', siteId, openId], queryFn: () => posService.sale(siteId, openId!), enabled: !!openId })
  const settings = useQuery({ queryKey: ['pos', 'settings', siteId], queryFn: () => posService.settings(siteId) })

  const refund = useMutation({
    mutationFn: (reason: string) => posService.refund(siteId, openId!, reason),
    onSuccess: () => toast.show({ message: 'Sale refunded', description: 'Give the money back to the customer.', variant: 'success' }),
    onError: (e) => toast.show({ message: 'Refund failed', description: getErrorMessage(e), variant: 'error' }),
    onSettled: () => { setRefunding(false); void qc.invalidateQueries({ queryKey: ['pos'] }) },
  })

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
      <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] m-0">Sales history</h1>
      <div className="flex gap-2" role="tablist" aria-label="History">
        {(['sales', 'drafts'] as const).map((t) => (
          <Button key={t} skin="cms" size="sm" role="tab" aria-selected={tab === t} variant={tab === t ? 'primary' : 'secondary'} onClick={() => setTab(t)}>
            {t === 'sales' ? 'Sales' : 'Drafts'}
          </Button>
        ))}
      </div>
      {tab === 'drafts' && <Drafts siteId={siteId} />}
      {tab === 'sales' && <>
      {sales.isError && <p className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(sales.error)}</p>}
      <EnterpriseDataTable<Row>
        skin="cms"
        data={(sales.data?.sales ?? []) as Row[]}
        loading={sales.isLoading}
        searchPlaceholder="Receipt number or customer"
        server={{ total: sales.data?.total ?? 0, limit: LIMIT, offset, onPageChange: setOffset, search: filter.q, onSearchChange: (q) => change({ q }) }}
        emptyTitle="No sales"
        emptyDescription="Sales from the till appear here."
        rightToolbar={(
          <div className="flex flex-wrap gap-2">
            <div className="w-44">
              <Select aria-label="Status" value={filter.status} onChange={(v) => change({ status: v as typeof filter.status })}
                options={[{ value: '', label: 'All' }, { value: 'completed', label: 'Completed' }, { value: 'refunded', label: 'Refunded' }]} />
            </div>
            {shops.length > 1 && (
              <div className="w-44">
                <Select aria-label="Store" value={filter.store_id} onChange={(v) => change({ store_id: v })}
                  options={[{ value: '', label: 'All stores' }, ...shops.map((s) => ({ value: s.id, label: s.label }))]} />
              </div>
            )}
            <input className="cms-input" style={{ width: 'auto' }} type="date" aria-label="From date" value={filter.from} onChange={(e) => change({ from: e.target.value })} />
            <input className="cms-input" style={{ width: 'auto' }} type="date" aria-label="To date" value={filter.to} onChange={(e) => change({ to: e.target.value })} />
          </div>
        )}
        columns={[
          { key: 'receipt', label: 'Receipt', minWidth: 150, render: (r) => r.metadata?.receipt_no ?? `#${r.id.slice(0, 8).toUpperCase()}` },
          { key: 'created_at', label: 'Time', minWidth: 160, render: (r) => new Date(r.created_at).toLocaleString('id-ID') },
          { key: 'customer_name', label: 'Customer', minWidth: 140, render: (r) => r.customer_name ?? 'Walk-in' },
          { key: 'served_by', label: 'Served by', minWidth: 140, render: (r) => r.metadata?.served_by ?? '—' },
          { key: 'items', label: 'Items', align: 'right', minWidth: 70, render: (r) => r.order_items.reduce((s, i) => s + i.quantity, 0) },
          { key: 'payment_method', label: 'Paid by', minWidth: 90 },
          { key: 'total_amount', label: 'Total', align: 'right', minWidth: 120, render: (r) => formatIdr(Number(r.total_amount)) },
          ...(shops.length > 1 ? [{ key: 'store', label: 'Store', minWidth: 120, render: (r: PosSaleRow) => r.metadata?.store?.name ?? '' }] : []),
          { key: 'status', label: 'Status', minWidth: 100 },
        ]}
        onRowClick={(r) => setOpenId(r.id)}
        rowActions={() => [{ icon: <Eye className="w-4 h-4" />, label: 'View receipt', onClick: (r) => setOpenId(r.id) }]}
      />
      </>}

      {openId && (
        <Modal open onClose={() => setOpenId(null)} title="Sale" closeIcon={<X className="w-4 h-4" aria-label="Close" />}
          footer={<>
            {isManager && ['completed', 'confirmed', 'processing', 'packed'].includes(sale.data?.status ?? '') && <Button skin="cms" variant="danger" onClick={() => setRefunding(true)}>Refund</Button>}
            <Button skin="cms" variant="secondary" disabled={!sale.data || !catalog.data} onClick={() => void buyAgain(sale.data!)}>Buy again</Button>
            <Button skin="cms" disabled={!sale.data} onClick={() => window.print()}>Print receipt</Button>
          </>}>
          {sale.data && <Receipt sale={sale.data} siteName={siteName} settings={settings.data} />}
          {sale.isLoading && <p className="font-body text-sm">Loading…</p>}
          {sale.isError && <p className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(sale.error)}</p>}
        </Modal>
      )}
      <ConfirmDialog
        open={refunding}
        onClose={() => setRefunding(false)}
        onConfirm={(reason) => { if (!refund.isPending) refund.mutate(reason ?? '') }}
        title="Refund this sale?"
        description="The whole sale is refunded: stock returns, bookings are cancelled and loyalty points are taken back. You hand the money back yourself."
        confirmLabel="Refund"
        variant="danger"
        reasonRequired
        closeIcon={<X className="w-4 h-4" aria-label="Close" />}
      />
    </div>
  )
}
