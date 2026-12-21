// Accounting: headline figures, profit and loss, sales by type, expenses, and the order history with CSV and PDF export.
// Every figure comes from the server (accounting.logic.ts); the PDF is laid out here from the same rows.
// Layout follows the other list pages: p-6 container, h1 header, StatCard row, cms-card tables.
import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Banknote, Clock, Download, FileText, Globe, Receipt, ShoppingBag, Store, TrendingUp } from 'lucide-react'
import {
  Badge, Button, DataTable, EnterpriseDataTable, Select, getErrorMessage, useDebounced, useToast, useWebsiteStore,
  type DataTableColumn, type EDTColumn,
} from '@litostudio/ui-cms'
import { StatCard } from '@/components/molecules/StatCard'
import { accountingService, type AccountingFilters, type AccountingRow, type TypeBreakdown } from '@/services/accounting.service'
import { useAuthStore } from '@/stores/auth.store'
import { downloadBlob, formatIdr } from '@/lib/utils'
import { shippingOriginsService } from '@/services/shipping-origins.service'
import { AccountingSummary } from './AccountingSummary'
import { CashFlowSection } from './CashFlowSection'
import { ExpensesSection } from './ExpensesSection'
import { PayablesSection } from './PayablesSection'
import { PeriodSelect } from './PeriodSelect'
import { ProfitLossSection } from './ProfitLossSection'
import { QualitySection } from './QualitySection'
import { ReceivablesSection } from './ReceivablesSection'
import { useAccountingSummary } from './useAccountingSummary'
import { buildAccountingPdf } from './accountingPdf'
import {
  MONEY_CLASS, SETTLEMENT, TYPE_LABEL, TYPE_LABEL_PLURAL, isPeriod, rangeParams, rangeValid, wibDate, type RangeSel,
} from './accounting.format'

const LIMIT = 25

const TYPE_OPTIONS = [{ value: '', label: 'All types' }, ...Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))]
const PAYMENT_OPTIONS = [{ value: '', label: 'All payments' }, { value: 'received', label: 'Received' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'void', label: 'Void (cancelled / expired)' }]
const CHANNEL_OPTIONS = [{ value: '', label: 'All channels' }, { value: 'online', label: 'Online' }, { value: 'pos', label: 'POS' }]

// ── Sales by type ─────────────────────────────────────────────────────────────

interface TypeRow { key: string; label: string; orders: number | null; quantity: number | null; amount: number; share: string; strong?: boolean; muted?: boolean }

function typeRows(types: TypeBreakdown[], totalSales: number, adjustments: number): TypeRow[] {
  if (types.length === 0) return []
  return [
    ...types.map((t) => ({
      key: t.type, label: TYPE_LABEL_PLURAL[t.type], orders: t.orders, quantity: t.quantity, amount: t.amount,
      share: totalSales ? `${Math.round((t.amount / totalSales) * 100)}%` : '-',
    })),
    { key: 'adjustments', label: 'Shipping and tax added, discounts taken off', orders: null, quantity: null, amount: adjustments, share: '', muted: true },
    { key: 'total', label: 'Total sales', orders: null, quantity: null, amount: totalSales, share: '', strong: true },
  ]
}

const cellText = (r: TypeRow) => (r.strong ? 'font-semibold' : r.muted ? 'text-[var(--text-muted)]' : '')
const TYPE_COLUMNS: DataTableColumn<TypeRow>[] = [
  { key: 'label', header: 'Type', render: (r) => <span className={cellText(r)}>{r.label}</span> },
  { key: 'orders', header: 'Orders', className: 'text-right', headerClass: 'text-right', render: (r) => r.orders ?? '' },
  { key: 'quantity', header: 'Quantity', className: 'text-right', headerClass: 'text-right', render: (r) => r.quantity ?? '' },
  { key: 'amount', header: 'Amount', className: 'text-right whitespace-nowrap', headerClass: 'text-right', render: (r) => <span className={cellText(r)}>{formatIdr(r.amount)}</span> },
  { key: 'share', header: 'Share', className: 'text-right', headerClass: 'text-right', render: (r) => r.share },
]

// ── History ───────────────────────────────────────────────────────────────────

type Row = AccountingRow & Record<string, unknown>
const HISTORY_COLUMNS: EDTColumn<Row>[] = [
  { key: 'date', label: 'Date', minWidth: 140, render: (r) => wibDate(r.date) },
  { key: 'invoice', label: 'Invoice', minWidth: 130 },
  { key: 'customer', label: 'Customer', minWidth: 130 },
  { key: 'type', label: 'Type', minWidth: 80, render: (r) => TYPE_LABEL[r.type] },
  { key: 'items', label: 'Items', minWidth: 200, render: (r) => <span className="block max-w-[260px] truncate" title={r.items}>{r.items}</span> },
  { key: 'channel', label: 'Channel', minWidth: 80, render: (r) => <span className="capitalize">{r.channel}</span> },
  { key: 'settlement', label: 'Payment', minWidth: 100, render: (r) => <Badge variant={SETTLEMENT[r.settlement].variant}>{SETTLEMENT[r.settlement].label}</Badge> },
  { key: 'total', label: 'Total', align: 'right', minWidth: 120, render: (r) => formatIdr(r.total) },
  { key: 'refunded', label: 'Refunded', align: 'right', minWidth: 110, render: (r) => (r.refunded ? formatIdr(r.refunded) : '-') },
  { key: 'net', label: 'Net received', align: 'right', minWidth: 120, render: (r) => (r.net ? formatIdr(r.net) : '-') },
]

export default function AccountingPage() {
  const toast = useToast()
  const [params] = useSearchParams()
  // The dashboard links here with the period it showed (and a #section to scroll to).
  const [range, setRange] = useState<RangeSel>(() => { const p = params.get('period'); return { period: isPeriod(p) ? p : 'month' } })
  const { hash } = useLocation()
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.() }, [hash])
  const role = useAuthStore((st) => st.user?.org_role)
  const canEditExpenses = role === 'owner' || role === 'admin'
  const [type, setType] = useState('')
  const [payment, setPayment] = useState('')
  const [channel, setChannel] = useState('')
  const [storeId, setStoreId] = useState('')
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const stores = useQuery({ queryKey: ['accounting', 'stores', siteId], queryFn: () => shippingOriginsService.getList(siteId!), enabled: !!siteId, staleTime: 60_000 })
  const shops = stores.data ?? []
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null)

  const filters: AccountingFilters = { ...rangeParams(range), q, type, payment, channel, store_id: storeId }
  // The page belongs to the filters it was chosen under; any other filters start again at page 1 (no effect, no extra request).
  const filtersKey = JSON.stringify(filters)
  const [paging, setPaging] = useState({ key: filtersKey, offset: 0 })
  const offset = paging.key === filtersKey ? paging.offset : 0
  const setOffset = (o: number) => setPaging({ key: filtersKey, offset: o })

  const summary = useAccountingSummary(range)
  const list = useQuery({
    queryKey: ['accounting', 'transactions', filters, offset],
    queryFn: () => accountingService.getTransactions({ ...filters, page: offset / LIMIT + 1, page_size: LIMIT }),
    enabled: rangeValid(range),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
  const total = list.data?.total ?? 0
  const s = summary.data
  const from = list.data?.from_date ?? s?.from_date ?? ''
  const to = list.data?.to_date ?? s?.to_date ?? ''
  const ordersNote = s && (s.orders_delta === 0 ? 'Same as the previous period' : `${s.orders_delta > 0 ? '+' : ''}${s.orders_delta} vs previous period`)
  const channelCard = (c: { channel: string; orders: number; amount: number }) => (
    <StatCard key={c.channel} testId={`acct-channel-${c.channel}`} icon={c.channel === 'pos' ? Store : Globe}
      iconBg="rgba(17,17,17,0.06)" iconColor="var(--text-muted)" label={`${c.channel === 'pos' ? 'POS' : 'Online'} sales`}
      note={`${c.orders} orders`} value={formatIdr(c.amount)} valueClassName={MONEY_CLASS} />
  )

  const filterNote = [type && TYPE_LABEL[type as keyof typeof TYPE_LABEL], payment, channel, shops.find((s) => s.id === storeId)?.label, q && `"${q}"`].filter(Boolean).join(', ')
  const exportCsv = async () => {
    setBusy('csv')
    try { downloadBlob(await accountingService.downloadCsv(filters), `accounting-${from}_${to}.csv`) }
    catch (err) { toast.show({ message: 'Could not download the CSV', description: getErrorMessage(err), variant: 'error' }) }
    finally { setBusy(null) }
  }
  const exportPdf = async () => {
    setBusy('pdf')
    try {
      const all = await accountingService.getTransactions({ ...filters, all: true })
      const bytes = await buildAccountingPdf(all, filterNote)
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `accounting-${from}_${to}.pdf`)
    }
    catch (err) { toast.show({ message: 'Could not build the PDF', description: getErrorMessage(err), variant: 'error' }) }
    finally { setBusy(null) }
  }

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div className="flex items-end justify-between gap-4 flex-wrap">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">Accounting</h1>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Sales, income, expenses and profit across products, services, packages and projects.</p>
      </div>
      <PeriodSelect value={range} onChange={setRange} allowCustom from={s?.from_date} to={s?.to_date} />
      </div>

      <AccountingSummary range={range} />

      <div className="flex gap-4 flex-wrap">
        <StatCard testId="acct-orders" loading={summary.isLoading} icon={ShoppingBag} iconBg="rgba(34,197,94,0.12)" iconColor="#22c55e"
          label="Orders" value={s?.orders ?? 0} note={ordersNote} />
        <StatCard testId="acct-sales" loading={summary.isLoading} icon={TrendingUp} iconBg="rgba(212,168,83,0.12)" iconColor="var(--lito-gold)"
          label="Total sales" value={formatIdr(s?.total_sales ?? 0)} note={`${s?.orders ?? 0} orders`} valueClassName={MONEY_CLASS} />
        <StatCard testId="acct-unpaid" loading={summary.isLoading} icon={Clock} iconBg="rgba(212,168,83,0.08)" iconColor="var(--lito-gold-deep)"
          label="Unpaid" value={formatIdr(s?.unpaid_amount ?? 0)} note={`${s?.unpaid_orders ?? 0} orders to collect`} valueClassName={MONEY_CLASS} />
        <StatCard testId="acct-net" loading={summary.isLoading} icon={Banknote} iconBg="rgba(34,197,94,0.12)" iconColor="#22c55e"
          label="Net income" note="Received minus refunds" value={formatIdr(s?.net_income ?? 0)} valueClassName={MONEY_CLASS} />
        {(s?.by_channel ?? []).map(channelCard)}
      </div>

      <ProfitLossSection range={range} />

      <CashFlowSection range={range} />

      <QualitySection range={range} />

      <ReceivablesSection />

      <PayablesSection canEdit={canEditExpenses} />

      <section aria-label="Sales by type" className="space-y-3">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">Sales by type</h2>
        <div className="cms-card overflow-hidden">
          <DataTable<TypeRow>
            data={typeRows(s?.by_type ?? [], s?.total_sales ?? 0, s?.adjustments ?? 0)} columns={TYPE_COLUMNS} keyField="key" loading={summary.isLoading}
            emptyTitle="No sales in this period" emptyDescription="Orders placed in the period appear here, grouped by what was sold." emptyIcon={<Receipt />}
          />
        </div>
      </section>

      <ExpensesSection range={range} canEdit={canEditExpenses} />

      <section id="history" aria-label="History" className="space-y-3 scroll-mt-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">History</h2>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Every order in the range. Cancelled and expired orders are listed but not counted.</p>
        </div>
        {!rangeValid(range) && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">The start date is after the end date.</p>}
        {list.isError && <p role="alert" className="font-body text-sm text-[var(--s-danger)]">{getErrorMessage(list.error)}</p>}
        {list.data?.truncated && <p role="status" className="font-body text-xs text-[var(--s-draft-fg)]">This range has more than 10,000 orders. Narrow the dates to see them all.</p>}
        <EnterpriseDataTable<Row>
          skin="cms"
          data={(list.data?.rows ?? []) as Row[]}
          columns={HISTORY_COLUMNS}
          loading={list.isLoading}
          searchPlaceholder="Invoice, customer or item"
          server={{ total, limit: LIMIT, offset, onPageChange: setOffset, search, onSearchChange: setSearch }}
          emptyIcon={<Receipt />}
          emptyTitle="No orders for these filters"
          emptyDescription="Change the dates or filters to see more."
          rightToolbar={(
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-36"><Select aria-label="Type" value={type} onChange={setType} options={TYPE_OPTIONS} /></div>
              <div className="w-48"><Select aria-label="Payment" value={payment} onChange={setPayment} options={PAYMENT_OPTIONS} /></div>
              <div className="w-36"><Select aria-label="Channel" value={channel} onChange={setChannel} options={CHANNEL_OPTIONS} /></div>
              {shops.length > 1 && (
                <div className="w-40"><Select aria-label="Store" value={storeId} onChange={setStoreId} options={[{ value: '', label: 'All stores' }, ...shops.map((s) => ({ value: s.id, label: s.label }))]} /></div>
              )}
              <Button skin="cms" variant="secondary" size="sm" leftIcon={<Download className="w-3.5 h-3.5" />} onClick={exportCsv} loading={busy === 'csv'} disabled={busy !== null || total === 0}>Export CSV</Button>
              <Button skin="cms" variant="secondary" size="sm" leftIcon={<FileText className="w-3.5 h-3.5" />} onClick={exportPdf} loading={busy === 'pdf'} disabled={busy !== null || total === 0}>Export PDF</Button>
            </div>
          )}
        />
      </section>
    </div>
  )
}
