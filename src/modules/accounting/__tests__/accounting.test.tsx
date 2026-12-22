import { describe, it, expect, vi, beforeEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
// pdf-lib is a dependency of ui-cms, not of this app, so the test borrows ui-cms's copy.
import { PDFDocument } from '../../../../../../packages/ui-cms/node_modules/pdf-lib'

const { http, show, download } = vi.hoisted(() => ({ http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, show: vi.fn(), download: vi.fn() }))

vi.mock('@litostudio/ui-cms', async () => {
  // The real PDF builder (and its pdf-lib), everything else a light stand-in.
  const real = await import('../../../../../../packages/ui-cms/src/utils/tablePdf')
  return {
    http, buildTablePdf: real.buildTablePdf,
    useDebounced: <T,>(v: T) => v,
    useWebsiteStore: (sel: (s: { activeSite: { id: string } }) => unknown) => sel({ activeSite: { id: 'site-1' } }),
    isHttpError: (e: unknown) => e instanceof Error && 'status' in e,
    useToast: () => ({ show }),
    getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : 'error'),
    Skeleton: () => <div data-testid="skeleton" />,
    useFocusTrap: () => {},
    formatDateTime: (v: string | Date | null | undefined) => (v ? new Date(v).toISOString().slice(0, 10) : ''),
    BusyScope: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    draftMediaStore: { resolveUrl: async (u: string) => u },
    ImageUploader: ({ onChange }: { onChange: (u: string | null) => void }) => <button type="button" onClick={() => onChange('https://cdn.test/receipt.png')}>Pick receipt</button>,
    Input: ({ error: _e, ...p }: Record<string, unknown>) => <input {...p} />,
    Combobox: ({ value, onChange, ...p }: { value: string; onChange: (v: string) => void } & Record<string, unknown>) =>
      <input aria-label={String(p['aria-label'])} value={value} onChange={(e) => onChange(e.target.value)} />,
    ConfirmDialog: ({ open, onConfirm, title }: { open: boolean; onConfirm: () => void; title: string }) =>
      open ? <div role="dialog" aria-label={title}><button onClick={() => onConfirm()}>Confirm delete</button></div> : null,
    Badge: ({ children, variant }: { children: React.ReactNode; variant: string }) => <span data-variant={variant}>{children}</span>,
    Button: ({ children, onClick, disabled, loading, skin: _s, size: _z, variant: _v, leftIcon: _l, ...p }: Record<string, unknown> & { children?: React.ReactNode; onClick?: () => void; disabled?: boolean; loading?: boolean }) =>
      <button onClick={onClick} disabled={disabled || loading} {...p}>{children}</button>,
    Select: ({ value, onChange, options, ...p }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] } & Record<string, unknown>) =>
      <select aria-label={String(p['aria-label'])} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>,
    DataTable: ({ data, columns, emptyTitle }: { data: Record<string, unknown>[]; columns: { key: string; render?: (r: never) => React.ReactNode }[]; emptyTitle: string }) =>
      data.length === 0 ? <p>{emptyTitle}</p> : <table><tbody>{data.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r as never) : String((r as Record<string, unknown>)[c.key] ?? '')}</td>)}</tr>)}</tbody></table>,
    EnterpriseDataTable: ({ data, columns, emptyTitle, server, rightToolbar, searchPlaceholder }: {
      data: Record<string, unknown>[]; columns: { key: string; render?: (r: never) => React.ReactNode }[]; emptyTitle: string
      server: { total: number; limit: number; offset: number; onPageChange: (o: number) => void; search: string; onSearchChange: (q: string) => void }
      rightToolbar: React.ReactNode; searchPlaceholder: string
    }) => (
      <div>
        <input aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={server.search} onChange={(e) => server.onSearchChange(e.target.value)} />
        {rightToolbar}
        {data.length === 0 ? <p>{emptyTitle}</p> : <table><tbody>{data.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r as never) : String(r[c.key] ?? '')}</td>)}</tr>)}</tbody></table>}
        <span>{`offset ${server.offset} of ${server.total}`}</span>
        <button onClick={() => server.onPageChange(server.offset + server.limit)}>Next page</button>
      </div>
    ),
  }
})
const auth = vi.hoisted(() => ({ role: undefined as string | undefined }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (sel: (s: { user: { org_role: string } | null }) => unknown) => sel({ user: auth.role ? { org_role: auth.role } : null }) }))
const shops = vi.hoisted(() => ({ list: [] as { id: string; label: string }[] }))
vi.mock('@/services/shipping-origins.service', () => ({ shippingOriginsService: { getList: async () => shops.list } }))
vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), downloadBlob: download }))

import AccountingPage from '../AccountingPage'
import { DashboardAccounting } from '../DashboardAccounting'
import { buildAccountingPdf } from '../accountingPdf'
import { percentChange } from '../accounting.format'
import type { AccountingList, AccountingRow, AccountingSummary, Bill, CashFlow, Expense, PayablesSummary, ProfitLoss, Quality, Receivables } from '@/services/accounting.service'

const month = '2026-12'
const totals = {
  orders: 20, total_sales: 4_450_000, income_received: 4_050_000, paid_orders: 15, unpaid_amount: 400_000, unpaid_orders: 5,
  refunds: 100_000, net_income: 3_950_000, adjustments: -50_000,
  by_type: [
    { type: 'service' as const, orders: 8, quantity: 8, amount: 3_000_000 },
    { type: 'product' as const, orders: 12, quantity: 20, amount: 1_500_000 },
  ],
  by_channel: [{ channel: 'online', orders: 17, amount: 4_000_000 }, { channel: 'pos', orders: 3, amount: 450_000 }],
}
const summary: AccountingSummary = {
  ...totals, from_date: `${month}-01`, to_date: `${month}-31`, previous_from: '2026-11-01', previous_to: '2026-11-30',
  items_sold: 28, avg_sale: 222_500, previous_orders: 18, orders_delta: 2,
  previous: { orders: 18, income_received: 3_000_000, avg_sale: 200_000, items_sold: 20, refunds: 200_000 },
  trend: { unit: 'day', points: [{ key: '2026-12-01', amount: 0, orders: 0 }, { key: '2026-12-02', amount: 500_000, orders: 1 }, { key: '2026-12-03', amount: 1_000_000, orders: 2 }] },
  top_products: [{ name: 'Logo design', type: 'service', quantity: 3, amount: 2_000_000 }, { name: 'Mug', type: 'product', quantity: 10, amount: 800_000 }],
  truncated: false,
}
const profit: ProfitLoss = {
  from_date: `${month}-01`, to_date: `${month}-31`, previous_from: '2026-11-01', previous_to: '2026-11-30',
  gross_sales: 4_600_000, discounts: 100_000, refunds: 100_000, net_sales: 4_400_000, cogs: 400_000, gross_profit: 4_000_000, cost_coverage_pct: 60,
  tax_collected: 0, shipping_collected: 0,
  expenses: 1_000_000, expenses_by_category: [{ category: 'Rent / Utilities', amount: 700_000 }, { category: 'Marketing', amount: 300_000 }],
  estimated_profit: 3_000_000, margin_pct: 68.2, previous: { net_sales: 4_000_000, expenses: 1_200_000, estimated_profit: 2_800_000 }, truncated: false,
}
const quality: Quality = {
  from_date: `${month}-01`, to_date: `${month}-31`, previous_from: '2026-11-01', previous_to: '2026-11-30',
  returns: { total: 3, open: 1, completed: 1, rejected: 1, cancelled: 0, top_reasons: [{ reason: 'Wrong size', count: 2 }, { reason: 'Broken', count: 1 }] },
  return_rate: 15, refund_rate: 2.5, complaints: { total: 4, open: 2, resolved: 2, avg_resolution_days: 3.5, amount_disputed: 500_000 },
  warranty_claims: { total: 1, open: 0 }, previous: { return_rate: 10, refund_rate: 5, complaints: 6, warranty_claims: 0 }, truncated: false,
}
const cash: CashFlow = {
  from_date: `${month}-01`, to_date: `${month}-31`, previous_from: '2026-11-01', previous_to: '2026-11-30', unit: 'day',
  points: [{ key: '2026-12-02', money_in: 600_000, refunds: 0, expenses: 0, net: 600_000 }, { key: '2026-12-03', money_in: 0, refunds: 50_000, expenses: 250_000, net: -300_000 }],
  money_in: 600_000, refunds: 50_000, expenses: 250_000, net: 300_000, previous: { money_in: 400_000, out: 600_000, net: -200_000 }, truncated: false,
}
const receivables: Receivables = {
  as_of: '2026-12-21', total: 500_000, count: 2, truncated: false,
  buckets: [{ key: '0-30', label: '0 to 30 days', count: 1, amount: 100_000 }, { key: '31-60', label: '31 to 60 days', count: 0, amount: 0 },
    { key: '61-90', label: '61 to 90 days', count: 0, amount: 0 }, { key: '90+', label: 'Over 90 days', count: 1, amount: 400_000 }],
  oldest: [{ id: 'o1', date: '2026-08-01', days: 142, total: 400_000, invoice: 'INV-OLD', customer: 'Doni', channel: 'online' }, { id: 'o2', date: '2026-12-20', days: 1, total: 100_000, invoice: 'INV-NEW', customer: 'Walk-in', channel: 'pos' }],
}
const payablesSummary: PayablesSummary = {
  as_of: '2026-12-21', open_total: 450_000, open_count: 3, overdue_total: 300_000, overdue_count: 1, due_soon_total: 50_000, due_soon_count: 1, truncated: false,
  buckets: [{ key: 'not_due', label: 'Not yet due', count: 2, amount: 150_000 }, { key: '1-30', label: '1 to 30 days late', count: 1, amount: 300_000 }, { key: '31-60', label: '31 to 60 days late', count: 0, amount: 0 }, { key: '60+', label: 'Over 60 days late', count: 0, amount: 0 }],
}
const bill = (over: Partial<Bill> = {}): Bill => ({
  id: 'b1', site_id: null, vendor: 'PLN', bill_number: 'INV-7', category: 'Rent / Utilities', amount: 300_000, bill_date: '2026-11-20', due_date: '2026-12-10', notes: null,
  paid_on: null, paid_method: null, expense_id: null, status: 'overdue', days_overdue: 11, ...over,
})
const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'e1', site_id: null, category: 'Marketing', amount: 300_000, expense_date: '2026-12-05', payment_method: 'bank_transfer', vendor: 'Meta', notes: null, receipt_url: null, ...over,
})
const row = (over: Partial<AccountingRow> = {}): AccountingRow => ({
  id: 'r1', date: '2026-12-10T03:00:00Z', invoice: 'INV-1', customer: 'Doni', type: 'service',
  items: 'Logo design x1', channel: 'online', payment_status: 'paid', settlement: 'received',
  subtotal: 500_000, discount: 0, tax: 0, shipping: 0, total: 500_000, refunded: 0, net: 500_000, ...over,
})
const list = (rows: AccountingRow[], over: Partial<AccountingList> = {}): AccountingList =>
  ({ rows, total: rows.length, page: 1, page_size: 25, from_date: `${month}-01`, to_date: `${month}-31`, totals, truncated: false, ...over })

function serve(rows: AccountingRow[] = [row(), row({ id: 'r2', invoice: 'INV-2', customer: 'Rara', settlement: 'unpaid', payment_status: 'unpaid', net: 0, type: 'mixed' })], expenses: Expense[] = [expense()], over: Partial<AccountingSummary> = {}, bills: Bill[] = [bill(), bill({ id: 'b2', vendor: 'Landlord', bill_number: null, amount: 50_000, due_date: '2026-12-25', status: 'open', days_overdue: 0 }), bill({ id: 'b3', vendor: 'Supplier', amount: 100_000, status: 'paid', days_overdue: 0, paid_on: '2026-12-02', paid_method: 'cash' })]) {
  http.get.mockImplementation(async (url: string) => {
    if (url.endsWith('/payables/summary')) return { data: payablesSummary }
    if (url.endsWith('/summary')) return { data: { ...summary, ...over } }
    if (url.endsWith('/profit-loss')) return { data: profit }
    if (url.endsWith('/quality')) return { data: quality }
    if (url.endsWith('/cash-flow')) return { data: cash }
    if (url.endsWith('/receivables')) return { data: receivables }
    if (url.endsWith('/payables')) return { data: { rows: bills, total: bills.length, page: 1, page_size: 25 } }
    if (url.endsWith('/expenses/categories')) return { data: { defaults: ['Marketing', 'Other Expenses'], custom: ['Tea for the team'] } }
    if (url.endsWith('/expenses')) return { data: { rows: expenses, total: expenses.length, page: 1, page_size: 25, total_amount: expenses.reduce((n, e) => n + e.amount, 0) } }
    return { data: list(rows) }
  })
}
const tail = (url: string) => (url.endsWith('/receivables') ? { data: receivables } : url.endsWith('/payables/summary') ? { data: payablesSummary } : url.endsWith('/payables') ? { data: { rows: [], total: 0, page: 1, page_size: 25 } } : null)
const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{ui}</MemoryRouter></QueryClientProvider>)
const callsTo = (suffix: string) => http.get.mock.calls.filter((c) => String(c[0]).endsWith(suffix))

const history = () => within(screen.getByRole('region', { name: 'History' }))

describe('accounting summary cards', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })

  it('shows the headline figures with the change against the previous period', async () => {
    wrap(<AccountingPage />)
    const income = within(await screen.findByTestId('acct-income'))
    expect(await income.findByText(/4\.050\.000/)).toBeTruthy()
    expect(income.getByText('+35%').getAttribute('data-variant')).toBe('success')
    expect(within(screen.getByTestId('acct-avg')).getByText('+11%')).toBeTruthy()
    expect(within(screen.getByTestId('acct-items')).getByText('+40%')).toBeTruthy()
    // Fewer refunds than the period before is good news, so a fall reads green.
    expect(within(screen.getByTestId('acct-refunds')).getByText('-50%').getAttribute('data-variant')).toBe('success')
    expect(within(screen.getByTestId('acct-sales')).getByText(/4\.450\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('acct-unpaid')).getByText('5 orders to collect')).toBeTruthy()
    expect(within(screen.getByTestId('acct-orders')).getByText('20')).toBeTruthy()
    expect(within(screen.getByTestId('acct-orders')).getByText('+2 vs previous period')).toBeTruthy()
  })

  it('a rise in refunds reads red, and no earlier period says so instead of inventing a percentage', async () => {
    http.get.mockImplementation(async (url: string) => (tail(url) ?? (url.endsWith('/summary')
      ? { data: { ...summary, refunds: 300_000, previous: { ...summary.previous, income_received: 0 } } } : url.endsWith('/profit-loss') ? { data: profit } : url.endsWith('/quality') ? { data: quality } : url.endsWith('/cash-flow') ? { data: cash } : { data: list([]) })))
    wrap(<AccountingPage />)
    expect((await within(await screen.findByTestId('acct-refunds')).findByText('+50%')).getAttribute('data-variant')).toBe('danger')
    expect(within(screen.getByTestId('acct-income')).getByText('No earlier period to compare')).toBeTruthy()
  })

  it('sends the preset the user picks, and dates only for a custom range', async () => {
    wrap(<AccountingPage />)
    await screen.findByTestId('acct-income')
    expect(callsTo('/accounting/summary').at(-1)![1].params).toEqual({ period: 'month' })
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'week' } })
    await waitFor(() => expect(callsTo('/accounting/summary').at(-1)![1].params).toEqual({ period: 'week' }))
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ period: 'week' }))
    expect(screen.queryByLabelText('From date')).toBeNull()

    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'custom' } })
    fireEvent.change(await screen.findByLabelText('From date'), { target: { value: '2026-12-02' } })
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-12-09' } })
    await waitFor(() => expect(callsTo('/accounting/summary').at(-1)![1].params).toEqual({ from_date: '2026-12-02', to_date: '2026-12-09' }))
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ from_date: '2026-12-02', to_date: '2026-12-09' }))
    expect(callsTo('/transactions').at(-1)![1].params).not.toHaveProperty('period')
    expect(callsTo('/profit-loss').at(-1)![1].params).toEqual({ from_date: '2026-12-02', to_date: '2026-12-09' })
  })

  it('a custom range that ends before it starts shows an error and asks the server for nothing', async () => {
    wrap(<AccountingPage />)
    await screen.findByTestId('acct-income')
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'custom' } })
    fireEvent.change(await screen.findByLabelText('From date'), { target: { value: '2026-12-09' } })
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-12-02' } })
    expect(await screen.findByText('The start date is after the end date.')).toBeTruthy()
    expect(http.get.mock.calls.some((c) => c[1]?.params?.from_date === '2026-12-09')).toBe(false)
  })

  it('warns when the server could only read part of the period', async () => {
    serve(undefined, undefined, { truncated: true })
    wrap(<AccountingPage />)
    expect(await screen.findByText(/newest 10,000/)).toBeTruthy()
  })

  it('percent change is whole percent, and null with nothing to compare', () => {
    expect(percentChange(110, 100)).toBe(10)
    expect(percentChange(0, 100)).toBe(-100)
    expect(percentChange(5, 0)).toBeNull()
  })
})

describe('profit and loss', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })

  it('lays out net sales, expenses by category and the estimated profit, with the change', async () => {
    wrap(<AccountingPage />)
    const pl = within(await screen.findByRole('region', { name: 'Profit and loss' }))
    expect(await pl.findByText('Net sales')).toBeTruthy()
    expect(pl.getByText(/4\.400\.000/)).toBeTruthy()
    expect(pl.getByText('+10%')).toBeTruthy()                 // net sales 4.4M against 4.0M
    expect(pl.getByText('Rent / Utilities')).toBeTruthy()
    expect(pl.getByText('Cost of goods')).toBeTruthy()
    expect(pl.getByText('Gross profit')).toBeTruthy()
    expect(pl.getByText('Estimated profit (68.2% margin)')).toBeTruthy()
    expect(pl.getByText(/3\.000\.000/)).toBeTruthy()
    expect(pl.getByText('+7%')).toBeTruthy()                 // profit 3.0M against 2.8M
  })

  it('warns that profit is rough while only some sales have a cost price, and says why', async () => {
    wrap(<AccountingPage />)
    const note = await screen.findByText(/Cost prices are set for 60% of item sales/)
    expect(note.textContent).toMatch(/count as free/)
    expect(note.textContent).toMatch(/cost price from the day it was made/)
  })

  it.each([null, 0])('asks the owner to add cost prices when coverage is %s', async (coverage) => {
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, o?: unknown) => (url.endsWith('/profit-loss')
      ? { data: { ...profit, cogs: 0, gross_profit: profit.net_sales, cost_coverage_pct: coverage } } : base(url, o)))
    wrap(<AccountingPage />)
    expect(await screen.findByText(/Add a cost price to your products/)).toBeTruthy()
    expect(screen.queryByText(/Cost prices are set for/)).toBeNull()
  })

  it('no coverage note once every item sale has a cost price', async () => {
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, o?: unknown) => (url.endsWith('/profit-loss') ? { data: { ...profit, cost_coverage_pct: 100 } } : base(url, o)))
    wrap(<AccountingPage />)
    await screen.findByText('Gross profit')
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('shows an error line instead of an empty table when it cannot load', async () => {
    http.get.mockImplementation(async (url: string) => {
      if (url.endsWith('/profit-loss')) throw new Error('boom')
      const extra = tail(url)
      if (extra) return extra
      if (url.endsWith('/quality')) return { data: quality }
      if (url.endsWith('/cash-flow')) return { data: cash }
      return url.endsWith('/summary') ? { data: summary } : url.endsWith('/expenses') ? { data: { rows: [], total: 0, page: 1, page_size: 25, total_amount: 0 } } : { data: list([]) }
    })
    wrap(<AccountingPage />)
    expect(await screen.findByText('Could not load profit and loss.')).toBeTruthy()
  })
})

describe('returns and complaints', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })

  it('shows the rates against the previous period, the complaint counts and the top reasons', async () => {
    wrap(<AccountingPage />)
    const rate = within(await screen.findByTestId('q-return-rate'))
    expect(await rate.findByText('15%')).toBeTruthy()
    expect(rate.getByText('3 returns, 1 still open')).toBeTruthy()
    expect(rate.getByText('+50%').getAttribute('data-variant')).toBe('danger')        // 15% against 10%: worse
    expect(within(screen.getByTestId('q-refund-rate')).getByText('2.5%')).toBeTruthy()
    expect(within(screen.getByTestId('q-refund-rate')).getByText('-50%').getAttribute('data-variant')).toBe('success')
    const c = within(screen.getByTestId('q-complaints'))
    expect(c.getByText('4')).toBeTruthy()
    expect(c.getByText('2 open, 3.5 days to resolve')).toBeTruthy()
    expect(c.getByText('-33%').getAttribute('data-variant')).toBe('success')
    expect(within(screen.getByTestId('q-warranty')).getByText('0 open')).toBeTruthy()
    const section = within(screen.getByRole('region', { name: 'Returns and complaints' }))
    expect(section.getByText('Wrong size')).toBeTruthy()
    expect(section.getByText('2 returns')).toBeTruthy()
    expect(section.getByText('1 return')).toBeTruthy()
  })

  it('shows a dash, not 0%, when there were no orders to divide by', async () => {
    serve()
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, o?: unknown) => (url.endsWith('/quality')
      ? { data: { ...quality, return_rate: null, refund_rate: null, returns: { ...quality.returns, total: 0, top_reasons: [] } } } : base(url, o)))
    wrap(<AccountingPage />)
    expect(await within(await screen.findByTestId('q-return-rate')).findByText('-')).toBeTruthy()
    expect(within(screen.getByTestId('q-refund-rate')).getByText('-')).toBeTruthy()
    expect(screen.queryByText('Top return reasons')).toBeNull()
  })

  it('asks for the same period as the rest of the page, and says so when it cannot load', async () => {
    wrap(<AccountingPage />)
    await screen.findByTestId('q-return-rate')
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'quarter' } })
    await waitFor(() => expect(callsTo('/quality').at(-1)![1].params).toEqual({ period: 'quarter' }))
    cleanup()
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, o?: unknown) => { if (url.endsWith('/quality')) throw new Error('boom'); return base(url, o) })
    wrap(<AccountingPage />)
    expect(await screen.findByText('Could not load returns and complaints.')).toBeTruthy()
  })
})

describe('cash flow', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })

  it('shows money in, money out and the net change against the period before', async () => {
    wrap(<AccountingPage />)
    const inn = within(await screen.findByTestId('cf-in'))
    expect(await inn.findByText(/600\.000/)).toBeTruthy()
    expect(inn.getByText('+50%').getAttribute('data-variant')).toBe('success')
    const out = within(screen.getByTestId('cf-out'))
    expect(out.getByText(/300\.000/)).toBeTruthy()                                    // 50.000 refunds + 250.000 expenses
    expect(out.getByText(/Refunds Rp.*50\.000, expenses Rp.*250\.000/)).toBeTruthy()
    expect(out.getByText('-50%').getAttribute('data-variant')).toBe('success')        // 300k out against 600k: less spending
    expect(within(screen.getByTestId('cf-net')).getByText(/300\.000/)).toBeTruthy()
    expect(screen.getByText(/No bank balance is kept/)).toBeTruthy()
  })

  it('a bar pair names its day and the three figures on hover', async () => {
    wrap(<AccountingPage />)
    const bar = await screen.findByLabelText(/3 Dec 2026: in Rp.*0, out Rp.*300\.000/)
    fireEvent.mouseEnter(bar)
    const tip = within(screen.getByRole('region', { name: 'Cash flow' })).getByRole('status').textContent ?? ''
    expect(tip).toContain('3 Dec 2026')
    expect(tip).toMatch(/net -Rp.*300\.000|net Rp.*-300\.000|net -\s?Rp/)
  })

  it('says so when no money moved, and when the figures cannot load', async () => {
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, o?: unknown) => (url.endsWith('/cash-flow')
      ? { data: { ...cash, points: [{ key: '2026-12-02', money_in: 0, refunds: 0, expenses: 0, net: 0 }], money_in: 0, refunds: 0, expenses: 0, net: 0 } } : base(url, o)))
    wrap(<AccountingPage />)
    expect(await screen.findByText('No money moved in this period.')).toBeTruthy()
    cleanup()
    http.get.mockImplementation(async (url: string, o?: unknown) => { if (url.endsWith('/cash-flow')) throw new Error('boom'); return base(url, o) })
    wrap(<AccountingPage />)
    expect(await screen.findByText('Could not load cash flow.')).toBeTruthy()
  })
})

describe('receivables', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })

  it('shows what customers owe, the ageing, and the longest unpaid orders; not tied to the period', async () => {
    wrap(<AccountingPage />)
    const total = within(await screen.findByTestId('rec-total'))
    expect(await total.findByText(/500\.000/)).toBeTruthy()
    expect(total.getByText('2 unpaid orders')).toBeTruthy()
    expect(within(screen.getByTestId('rec-old')).getByText(/400\.000/)).toBeTruthy()      // the 90+ bucket
    const region = within(screen.getByRole('region', { name: 'Receivables' }))
    await waitFor(() => expect(region.getByText('Over 90 days')).toBeTruthy())
    expect(region.getByText('INV-OLD')).toBeTruthy()
    expect(region.getByText('142')).toBeTruthy()
    expect(callsTo('/receivables')[0]![1]).toBeUndefined()      // no period or dates are sent
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'year' } })
    await waitFor(() => expect(callsTo('/accounting/summary').at(-1)![1].params).toEqual({ period: 'year' }))
    expect(callsTo('/receivables')).toHaveLength(1)
  })

  it('says so when it cannot load', async () => {
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, o?: unknown) => { if (url.endsWith('/receivables')) throw new Error('boom'); return base(url, o) })
    wrap(<AccountingPage />)
    expect(await screen.findByText('Could not load receivables.')).toBeTruthy()
  })
})

describe('payables', () => {
  const region = () => within(screen.getByRole('region', { name: 'Payables' }))
  const ready = () => waitFor(() => expect(within(region().getAllByRole('table').at(-1)!).getByText('Landlord')).toBeTruthy())
  beforeEach(() => { vi.clearAllMocks(); serve(); auth.role = undefined; http.post.mockResolvedValue({ data: {} }); http.patch.mockResolvedValue({ data: {} }); http.delete.mockResolvedValue({}) })

  it('shows what is owed, overdue and due soon, the ageing, and each bill with its status and days late', async () => {
    wrap(<AccountingPage />)
    expect(await within(await screen.findByTestId('pay-open')).findByText(/450\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('pay-open')).getByText('3 open bills')).toBeTruthy()
    expect(within(screen.getByTestId('pay-overdue')).getByText(/300\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('pay-soon')).getByText('1 bills')).toBeTruthy()
    await ready()
    const table = within(region().getAllByRole('table').at(-1)!)
    expect(table.getByText('Overdue').getAttribute('data-variant')).toBe('danger')
    expect(table.getByText('11 days late')).toBeTruthy()
    expect(table.getByText('Open').getAttribute('data-variant')).toBe('warning')
    expect(table.getByText('Paid').getAttribute('data-variant')).toBe('success')
    expect(table.getByText('2026-12-02')).toBeTruthy()
    expect(region().getByText('1 to 30 days late')).toBeTruthy()
  })

  it.each(['editor', 'viewer', undefined])('is read-only for %s', async (role) => {
    auth.role = role
    wrap(<AccountingPage />)
    await ready()
    expect(region().queryByText('Add bill')).toBeNull()
    expect(region().queryByLabelText('Mark PLN paid')).toBeNull()
    expect(region().queryByLabelText('Edit PLN')).toBeNull()
    expect(region().queryByLabelText('Delete PLN')).toBeNull()
  })

  it('a paid bill can only be deleted: no pay or edit button', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    expect(region().queryByLabelText('Mark Supplier paid')).toBeNull()
    expect(region().queryByLabelText('Edit Supplier')).toBeNull()
    expect(region().getByLabelText('Delete Supplier')).toBeTruthy()
    expect(region().getByLabelText('Mark PLN paid')).toBeTruthy()
  })

  it('filters by status on the server', async () => {
    wrap(<AccountingPage />)
    await ready()
    expect(callsTo('/payables').at(-1)![1].params).not.toHaveProperty('status')
    fireEvent.change(region().getByLabelText('Bill status'), { target: { value: 'overdue' } })
    await waitFor(() => expect(callsTo('/payables').at(-1)![1].params).toMatchObject({ status: 'overdue', page: '1' }))
  })

  it('an admin adds a bill: the server gets the typed values', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByText('Add bill'))
    const dialog = within(await screen.findByRole('dialog', { name: 'Add bill' }))
    fireEvent.change(dialog.getByLabelText('Vendor'), { target: { value: 'Telkom' } })
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '250000' } })
    fireEvent.change(dialog.getByLabelText('Bill date'), { target: { value: '2026-12-01' } })
    fireEvent.change(dialog.getByLabelText('Due date'), { target: { value: '2026-12-31' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add bill' }))
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1))
    expect(http.post.mock.calls[0]![0]).toBe('/api/v1/cms/accounting/payables')
    expect(http.post.mock.calls[0]![1]).toMatchObject({ vendor: 'Telkom', amount: 250_000, bill_date: '2026-12-01', due_date: '2026-12-31', category: 'Other Expenses', bill_number: null, notes: null, site_id: null })
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Bill added', variant: 'success' }))
  })

  it('refuses a missing vendor, a zero amount and a due date before the bill date before asking the server', async () => {
    auth.role = 'owner'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByText('Add bill'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.click(dialog.getByRole('button', { name: 'Add bill' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('Enter the vendor.'))
    fireEvent.change(dialog.getByLabelText('Vendor'), { target: { value: 'Telkom' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add bill' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('Enter an amount above zero.'))
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '10' } })
    fireEvent.change(dialog.getByLabelText('Bill date'), { target: { value: '2026-12-20' } })
    fireEvent.change(dialog.getByLabelText('Due date'), { target: { value: '2026-12-01' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add bill' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('The due date cannot be before the bill date.'))
    expect(http.post).not.toHaveBeenCalled()
  })

  it('edits an unpaid bill with its values filled in', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByLabelText('Edit PLN'))
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit bill' }))
    expect((dialog.getByLabelText('Amount (IDR)') as HTMLInputElement).value).toBe('300000')
    expect((dialog.getByLabelText('Bill number') as HTMLInputElement).value).toBe('INV-7')
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '320000' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(http.patch).toHaveBeenCalledTimes(1))
    expect(http.patch.mock.calls[0]![0]).toBe('/api/v1/cms/accounting/payables/b1')
    expect(http.patch.mock.calls[0]![1]).toMatchObject({ vendor: 'PLN', amount: 320_000, bill_number: 'INV-7', due_date: '2026-12-10' })
  })

  it('marks a bill paid with the date and method, then refreshes the expenses and profit figures it feeds', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    const plBefore = callsTo('/profit-loss').length
    const expensesBefore = callsTo('/expenses').length
    fireEvent.click(region().getByLabelText('Mark PLN paid'))
    const dialog = within(await screen.findByRole('dialog', { name: 'Mark bill paid' }))
    expect(dialog.getByText(/recorded as an expense in Rent \/ Utilities/)).toBeTruthy()
    fireEvent.change(dialog.getByLabelText('Paid on'), { target: { value: '2026-12-15' } })
    fireEvent.change(dialog.getByLabelText('Paid with'), { target: { value: 'cash' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1))
    expect(http.post.mock.calls[0]![0]).toBe('/api/v1/cms/accounting/payables/b1/pay')
    expect(http.post.mock.calls[0]![1]).toEqual({ paid_on: '2026-12-15', method: 'cash' })
    await waitFor(() => expect(callsTo('/profit-loss').length).toBeGreaterThan(plBefore))
    expect(callsTo('/expenses').length).toBeGreaterThan(expensesBefore)
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Bill paid and recorded as an expense' }))
  })

  it('will not pay before the bill date, and a failed payment keeps the dialog open with the reason', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByLabelText('Mark PLN paid'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByLabelText('Paid on'), { target: { value: '2026-11-01' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('The payment date cannot be before the bill date.'))
    expect(http.post).not.toHaveBeenCalled()
    http.post.mockRejectedValue(new Error('This bill was paid or removed a moment ago'))
    fireEvent.change(dialog.getByLabelText('Paid on'), { target: { value: '2026-12-15' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error', description: 'This bill was paid or removed a moment ago' })))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('deletes only after the confirmation', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByLabelText('Delete PLN'))
    expect(http.delete).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByText('Confirm delete'))
    await waitFor(() => expect(http.delete).toHaveBeenCalledWith('/api/v1/cms/accounting/payables/b1'))
  })
})

describe('expenses', () => {
  const region = () => within(screen.getByRole('region', { name: 'Expenses' }))
  // The table keeps a hidden copy of its cells for sizing; wait for the accessible one to hold the entry.
  const ready = () => waitFor(() => expect(within(region().getAllByRole('table').at(-1)!).getByText('Meta')).toBeTruthy())
  beforeEach(() => { vi.clearAllMocks(); serve(); auth.role = undefined; http.post.mockResolvedValue({ data: {} }); http.patch.mockResolvedValue({ data: {} }); http.delete.mockResolvedValue({}) })

  it.each(['editor', 'viewer', undefined])('is read-only for %s: the entries show, no add, edit or delete', async (role) => {
    auth.role = role
    wrap(<AccountingPage />)
    const exp = region()
    await waitFor(() => expect(within(exp.getByRole('table')).getByText('Meta')).toBeTruthy())
    expect(exp.queryByText('Add expense')).toBeNull()
    expect(exp.queryByLabelText('Edit Marketing')).toBeNull()
    expect(exp.queryByLabelText('Delete Marketing')).toBeNull()
    expect(exp.getByText(/Rp.*300\.000 across 1 entries/)).toBeTruthy()
    expect(callsTo('/expenses/categories')).toHaveLength(0) // only people who can add need the category list
  })

  it('an admin adds an expense: the server gets the typed values and the uploaded receipt, then every figure refreshes', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    const before = callsTo('/profit-loss').length
    fireEvent.click(region().getByText('Add expense'))
    const dialog = within(await screen.findByRole('dialog', { name: 'Add expense' }))
    fireEvent.change(dialog.getByLabelText('Category'), { target: { value: 'Tea for the team' } })
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '250000' } })
    fireEvent.change(dialog.getByLabelText('Vendor'), { target: { value: 'Warung' } })
    fireEvent.click(dialog.getByText('Pick receipt'))
    fireEvent.click(dialog.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(http.post).toHaveBeenCalledTimes(1))
    expect(http.post.mock.calls[0]![0]).toBe('/api/v1/cms/accounting/expenses')
    expect(http.post.mock.calls[0]![1]).toMatchObject({
      category: 'Tea for the team', amount: 250_000, vendor: 'Warung', payment_method: 'cash', site_id: null, notes: null, receipt_url: 'https://cdn.test/receipt.png',
    })
    await waitFor(() => expect(callsTo('/profit-loss').length).toBeGreaterThan(before))
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Expense added', variant: 'success' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('refuses a missing category, a zero amount, an empty date and a future date before asking the server', async () => {
    auth.role = 'owner'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByText('Add expense'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.click(dialog.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('Choose or type a category.'))
    fireEvent.change(dialog.getByLabelText('Category'), { target: { value: 'Marketing' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('Enter an amount above zero.'))
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '10' } })
    fireEvent.change(dialog.getByLabelText('Date'), { target: { value: '' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(dialog.getByRole('alert').textContent).toBe('The date cannot be empty or in the future.'))
    // A future date is stopped by the date field's own max, so the form never even submits.
    expect(dialog.getByLabelText('Date').getAttribute('max')).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    fireEvent.change(dialog.getByLabelText('Date'), { target: { value: '2999-01-01' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add expense' }))
    expect(http.post).not.toHaveBeenCalled()
  })

  it('edits an entry with its values filled in, and sends it to that entry', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByLabelText('Edit Marketing'))
    const dialog = within(await screen.findByRole('dialog', { name: 'Edit expense' }))
    expect((dialog.getByLabelText('Amount (IDR)') as HTMLInputElement).value).toBe('300000')
    expect((dialog.getByLabelText('Vendor') as HTMLInputElement).value).toBe('Meta')
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '350000' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(http.patch).toHaveBeenCalledTimes(1))
    expect(http.patch.mock.calls[0]![0]).toBe('/api/v1/cms/accounting/expenses/e1')
    expect(http.patch.mock.calls[0]![1]).toMatchObject({ category: 'Marketing', amount: 350_000, expense_date: '2026-12-05', payment_method: 'bank_transfer', vendor: 'Meta' })
  })

  it('deletes only after the confirmation', async () => {
    auth.role = 'admin'
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByLabelText('Delete Marketing'))
    expect(http.delete).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByText('Confirm delete'))
    await waitFor(() => expect(http.delete).toHaveBeenCalledWith('/api/v1/cms/accounting/expenses/e1'))
  })

  it('a failed save keeps the dialog open and tells the user why', async () => {
    auth.role = 'admin'
    http.post.mockRejectedValue(new Error('Category is too long'))
    wrap(<AccountingPage />)
    await ready()
    fireEvent.click(region().getByText('Add expense'))
    const dialog = within(await screen.findByRole('dialog'))
    fireEvent.change(dialog.getByLabelText('Category'), { target: { value: 'Marketing' } })
    fireEvent.change(dialog.getByLabelText('Amount (IDR)'), { target: { value: '5' } })
    fireEvent.click(dialog.getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error', description: 'Category is too long' })))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('asks the server for the same period as the rest of the page', async () => {
    wrap(<AccountingPage />)
    await ready()
    expect(callsTo('/expenses').at(-1)![1].params).toMatchObject({ period: 'month', page: '1', page_size: '25' })
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'year' } })
    await waitFor(() => expect(callsTo('/expenses').at(-1)![1].params).toMatchObject({ period: 'year' }))
  })
})

describe('accounting page', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })

  it('breaks sales down by type and reconciles to total sales', async () => {
    wrap(<AccountingPage />)
    const region = within(await screen.findByRole('region', { name: 'Sales by type' }))
    expect(await region.findByText('Services')).toBeTruthy()
    expect(region.getByText('Products')).toBeTruthy()
    expect(region.getByText(/3\.000\.000/)).toBeTruthy()
    expect(region.getByText('67%')).toBeTruthy()
    expect(region.getByText('Shipping and tax added, discounts taken off')).toBeTruthy()
    expect(region.getByText((t) => t.replace(/\s/g, '') === '-Rp50.000')).toBeTruthy()
    expect(region.getByText('Total sales')).toBeTruthy()
    expect(region.getByText(/4\.450\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('acct-net')).getByText(/3\.950\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('acct-refunds')).getByText(/100\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('acct-channel-pos')).getByText(/450\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('acct-channel-pos')).getByText('3 orders')).toBeTruthy()
  })

  it('lists history rows with type and payment badges', async () => {
    wrap(<AccountingPage />)
    const history = within(await screen.findByRole('region', { name: 'History' }))
    expect(await history.findByText('INV-1')).toBeTruthy()
    const table = within(history.getByRole('table'))
    expect(table.getByText('Mixed')).toBeTruthy()
    expect(table.getByText('Received').getAttribute('data-variant')).toBe('success')
    expect(table.getByText('Unpaid').getAttribute('data-variant')).toBe('warning')
    expect(history.getByText('offset 0 of 2')).toBeTruthy()
  })

  it('sends only the filters that are set, never the "all" placeholder', async () => {
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    const first = callsTo('/transactions').at(-1)![1].params
    expect(first).toMatchObject({ period: 'month', page: '1', page_size: '25' })
    expect(first).not.toHaveProperty('type')
    expect(first).not.toHaveProperty('payment')
    fireEvent.change(screen.getByLabelText('Payment'), { target: { value: 'unpaid' } })
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ payment: 'unpaid' }))
  })

  it('filters by store only when the website has more than one, and sends its id', async () => {
    shops.list = [{ id: 's1', label: 'Pusat' }]
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    expect(screen.queryByLabelText('Store')).toBeNull()
    cleanup()
    shops.list = [{ id: 's1', label: 'Pusat' }, { id: 's2', label: 'Cabang' }]
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    expect(callsTo('/transactions').at(-1)![1].params).not.toHaveProperty('store_id')
    fireEvent.change(await screen.findByLabelText('Store'), { target: { value: 's2' } })
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ store_id: 's2' }))
    shops.list = []
  })

  it('searches on the server after a short pause, and pages by offset', async () => {
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    fireEvent.change(history().getByLabelText('Invoice, customer or item'), { target: { value: 'galih' } })
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ q: 'galih', page: '1' }))
    fireEvent.click(history().getByText('Next page'))
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ q: 'galih', page: '2', page_size: '25' }))
  })

  it('a filter change on page 2 goes straight to page 1, without first asking for page 2 of the new filter', async () => {
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    fireEvent.click(history().getByText('Next page'))
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ page: '2' }))
    fireEvent.change(screen.getByLabelText('Payment'), { target: { value: 'unpaid' } })
    await waitFor(() => expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ payment: 'unpaid', page: '1' }))
    expect(callsTo('/transactions').some((c) => c[1].params.payment === 'unpaid' && c[1].params.page === '2')).toBe(false)
  })

  it('says so when nothing matches', async () => {
    serve([])
    wrap(<AccountingPage />)
    expect(await screen.findByText('No orders for these filters')).toBeTruthy()
    expect((screen.getByText('Export CSV') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByText('Export PDF') as HTMLButtonElement).disabled).toBe(true)
  })

  it('Export CSV asks the server for the same filters as a csv and saves the file', async () => {
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, opts?: { params?: Record<string, string> }) =>
      (opts?.params?.format === 'csv' ? new Blob(['a,b'], { type: 'text/csv' }) : base(url, opts)))
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    fireEvent.click(screen.getByText('Export CSV'))
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
    const csvCall = http.get.mock.calls.find((c) => c[1]?.params?.format === 'csv')!
    expect(csvCall[1]).toMatchObject({ responseType: 'blob', params: { period: 'month', format: 'csv' } })
    expect(csvCall[1].params).not.toHaveProperty('page')
    expect(download.mock.calls[0]![1]).toBe(`accounting-${month}-01_${month}-31.csv`)
  })

  it('Export PDF fetches every matching row and saves a real PDF', async () => {
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    fireEvent.click(screen.getByText('Export PDF'))
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1))
    expect(http.get.mock.calls.some((c) => c[1]?.params?.all === 'true')).toBe(true)
    const [blob, name] = download.mock.calls[0]! as [Blob, string]
    expect(name).toMatch(/^accounting-.*\.pdf$/)
    expect(blob.type).toBe('application/pdf')
    const head = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob.slice(0, 5)) })
    expect(head).toBe('%PDF-')
  })

  it('a failed export shows an error and does not save a file', async () => {
    const base = http.get.getMockImplementation()!
    http.get.mockImplementation(async (url: string, opts?: { params?: Record<string, string> }) => {
      if (opts?.params?.format === 'csv') throw new Error('boom')
      return base(url, opts)
    })
    wrap(<AccountingPage />)
    await screen.findByText('INV-1')
    fireEvent.click(screen.getByText('Export CSV'))
    await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ variant: 'error', description: 'boom' })))
    expect(download).not.toHaveBeenCalled()
  })
})

describe('dashboard accounting', () => {
  beforeEach(() => { vi.clearAllMocks(); serve() })
  const bars = () => within(screen.getByRole('list', { name: 'Income received by period' }))

  it('shows the headline figures, revenue bars, best sellers, profit and recent orders, with links to the full page', async () => {
    wrap(<DashboardAccounting />)
    expect(await within(await screen.findByTestId('acct-income')).findByText(/4\.050\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('acct-income')).getByText('+35%')).toBeTruthy()

    const top = within(screen.getByRole('region', { name: 'Top products' }))
    expect(top.getByText('Logo design')).toBeTruthy()
    expect(top.getByText('Service - 3 sold')).toBeTruthy()

    expect(within(await screen.findByTestId('dash-net-sales')).getByText(/4\.400\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('dash-expenses')).getByText(/1\.000\.000/)).toBeTruthy()
    expect(within(screen.getByTestId('dash-expenses')).getByText('-17%').getAttribute('data-variant')).toBe('success') // spending fell
    expect(within(screen.getByTestId('dash-profit')).getByText(/3\.000\.000/)).toBeTruthy()
    expect(within(await screen.findByTestId('dash-return-rate')).getByText('15%')).toBeTruthy()
    expect(within(screen.getByTestId('dash-complaints')).getByText('2')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Return rate, open returns and complaints' }).getAttribute('href')).toBe('/accounting?period=month#quality')

    const recent = within(screen.getByRole('region', { name: 'Recent transactions' }))
    expect(await recent.findByText('INV-1')).toBeTruthy()
    expect(recent.getByText('Received').getAttribute('data-variant')).toBe('success')
    expect(callsTo('/transactions').at(-1)![1].params).toMatchObject({ period: 'month', page: '1', page_size: '5' })

    const link = (name: string) => screen.getByRole('link', { name }).getAttribute('href')
    expect(screen.getByText('Open accounting').closest('a')?.getAttribute('href')).toBe('/accounting?period=month')
    expect(link('Net sales, open profit and loss')).toBe('/accounting?period=month#profit-loss')
    expect(link('Expenses, open expenses')).toBe('/accounting?period=month#expenses')
    expect(screen.getByText('See all').closest('a')?.getAttribute('href')).toBe('/accounting?period=month#history')
  })

  it('has presets only, and the links follow the period picked', async () => {
    wrap(<DashboardAccounting />)
    await screen.findByTestId('acct-income')
    expect(screen.queryByRole('option', { name: 'Custom range' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Period'), { target: { value: 'quarter' } })
    await waitFor(() => expect(callsTo('/accounting/summary').at(-1)![1].params).toEqual({ period: 'quarter' }))
    expect(screen.getByText('Open accounting').closest('a')?.getAttribute('href')).toBe('/accounting?period=quarter')
    expect(callsTo('/profit-loss').at(-1)![1].params).toEqual({ period: 'quarter' })
  })

  it('a bar shows its day and amount on hover, and the bars are reachable by keyboard', async () => {
    wrap(<DashboardAccounting />)
    await screen.findByTestId('acct-income')
    const bar = await screen.findByLabelText(/3 Dec 2026: Rp.*1\.000\.000/)
    expect(bars().getAllByRole('listitem')).toHaveLength(3)
    expect(bar.getAttribute('tabindex')).toBe('0')
    fireEvent.mouseEnter(bar)
    const tip = screen.getByRole('status').textContent ?? ''
    expect(tip).toMatch(/1\.000\.000/)
    expect(tip).toContain('3 Dec 2026')
    expect(tip).toContain('2 paid')
    fireEvent.mouseLeave(bar.parentElement!.parentElement!)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says so when nothing was received, and when nothing was sold', async () => {
    serve(undefined, undefined, { trend: { unit: 'day', points: [{ key: '2026-12-01', amount: 0, orders: 0 }] }, top_products: [], income_received: 0 })
    wrap(<DashboardAccounting />)
    expect(await screen.findByText('No income received in this period.')).toBeTruthy()
    expect(screen.getByText('Nothing sold in this period.')).toBeTruthy()
  })

  it.each([402, 403])('renders nothing when the server says %i (not allowed on this role or plan)', async (status) => {
    http.get.mockRejectedValue(Object.assign(new Error('no'), { status }))
    const { container } = wrap(<DashboardAccounting />)
    await waitFor(() => expect(http.get).toHaveBeenCalled())
    await waitFor(() => expect(container.querySelector('section')).toBeNull())
    expect(container.textContent).toBe('')
  })

  it('a real failure still shows the section with an error, not a silent gap', async () => {
    http.get.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }))
    wrap(<DashboardAccounting />)
    expect(await screen.findByText('Could not load the summary.')).toBeTruthy()
  })
})

describe('accounting PDF', () => {
  it('is a valid multi-page PDF for a long list, and survives characters it cannot draw', async () => {
    const rows = Array.from({ length: 120 }, (_, i) => row({ id: `r${i}`, invoice: `INV-${i}`, customer: i === 0 ? '李明 Müller' : 'Doni', items: 'A very long item name '.repeat(8) }))
    const bytes = await buildAccountingPdf(list(rows, { truncated: true }), 'Service, unpaid')
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
    const doc = await PDFDocument.load(bytes)
    expect(doc.getPageCount()).toBeGreaterThan(2)
  })

  it('an empty list still produces a one-page file', async () => {
    const doc = await PDFDocument.load(await buildAccountingPdf(list([]), ''))
    expect(doc.getPageCount()).toBe(1)
  })
})
