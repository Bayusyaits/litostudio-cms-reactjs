// @vitest-environment jsdom
// Renders the page with the real shared components (only the network is faked) so a wrong prop or a missing
// provider shows up here, not just in the browser.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

const { http } = vi.hoisted(() => ({ http: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))
vi.mock('@litostudio/ui-cms', async (orig) => ({ ...(await orig<typeof import('@litostudio/ui-cms')>()), http }))

import { ToastProvider } from '@litostudio/ui-cms'
import AccountingPage from '../AccountingPage'

const totals = {
  orders: 2, total_sales: 900_000, income_received: 500_000, paid_orders: 1, unpaid_amount: 400_000, unpaid_orders: 1,
  refunds: 0, net_income: 500_000, adjustments: 0,
  by_type: [{ type: 'service', orders: 1, quantity: 1, amount: 500_000 }, { type: 'product', orders: 1, quantity: 2, amount: 400_000 }],
  by_channel: [{ channel: 'online', orders: 2, amount: 900_000 }],
}
const row = (over: object) => ({
  id: 'r1', site_id: 's', date: '2026-12-10T03:00:00Z', invoice: 'INV-1', customer: 'Doni', type: 'service', types: ['service'], items: 'Logo x1', item_count: 1,
  channel: 'online', payment_method: 'qris', payment_status: 'paid', status: 'confirmed', settlement: 'received', subtotal: 500_000, discount: 0, tax: 0, shipping: 0,
  total: 500_000, refunded: 0, net: 500_000, ...over,
})

describe('Accounting page with the real shared components', () => {
  beforeEach(() => {
    const range = { from_date: '2026-12-01', to_date: '2026-12-31', previous_from: '2026-11-01', previous_to: '2026-11-30' }
    const summary = {
      ...totals, ...range, items_sold: 3, avg_sale: 450_000, previous_orders: 1, orders_delta: 1, truncated: false,
      previous: { orders: 1, income_received: 250_000, avg_sale: 250_000, items_sold: 1, refunds: 0 },
      trend: { unit: 'day', points: [{ key: '2026-12-02', amount: 500_000, orders: 1 }] },
      top_products: [{ name: 'Logo', type: 'service', quantity: 1, amount: 500_000 }],
    }
    const pl = { ...range, gross_sales: 900_000, discounts: 0, refunds: 0, net_sales: 900_000, cogs: 0, gross_profit: 900_000, cost_coverage_pct: null, tax_collected: 0, shipping_collected: 0, expenses: 100_000,
      expenses_by_category: [{ category: 'Marketing', amount: 100_000 }], estimated_profit: 800_000, margin_pct: 88.9, previous: { net_sales: 500_000, expenses: 0, estimated_profit: 500_000 }, truncated: false }
    http.get.mockImplementation(async (url: string) => {
      if (url.endsWith('/summary')) return { data: summary }
      if (url.endsWith('/profit-loss')) return { data: pl }
      if (url.endsWith('/receivables')) return { data: { as_of: '2026-12-21', total: 0, count: 0, buckets: [{ key: '0-30', label: '0 to 30 days', count: 0, amount: 0 }], oldest: [], truncated: false } }
      if (url.endsWith('/payables/summary')) return { data: { as_of: '2026-12-21', open_total: 0, open_count: 0, overdue_total: 0, overdue_count: 0, due_soon_total: 0, due_soon_count: 0, buckets: [{ key: 'not_due', label: 'Not yet due', count: 0, amount: 0 }], truncated: false } }
      if (url.endsWith('/payables')) return { data: { rows: [], total: 0, page: 1, page_size: 25 } }
      if (url.endsWith('/quality')) return { data: { ...range, returns: { total: 0, open: 0, completed: 0, rejected: 0, cancelled: 0, top_reasons: [] }, return_rate: 0, refund_rate: 0, complaints: { total: 0, open: 0, resolved: 0, avg_resolution_days: null, amount_disputed: 0 }, warranty_claims: { total: 0, open: 0 }, previous: { return_rate: 0, refund_rate: 0, complaints: 0, warranty_claims: 0 }, truncated: false } }
      if (url.endsWith('/cash-flow')) return { data: { ...range, unit: 'day', points: [], money_in: 0, refunds: 0, expenses: 0, net: 0, previous: { money_in: 0, out: 0, net: 0 }, truncated: false } }
      if (url.endsWith('/expenses')) return { data: { rows: [], total: 0, page: 1, page_size: 25, total_amount: 0 } }
      return { data: { rows: [row({}), row({ id: 'r2', invoice: 'INV-2', customer: 'Rara', settlement: 'unpaid', payment_status: 'unpaid', net: 0, total: 400_000, type: 'product', types: ['product'] })], total: 2, page: 1, page_size: 25, ...range, totals, truncated: false } }
    })
  })

  it('shows the cards, profit and loss, expenses, the by-type table and the history rows', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ToastProvider><MemoryRouter><AccountingPage /></MemoryRouter></ToastProvider>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Accounting', level: 1 })).toBeTruthy()
    expect(within(await screen.findByTestId('acct-sales')).getByText(/900\.000/)).toBeTruthy()

    const types = within(screen.getByRole('region', { name: 'Sales by type' }))
    await waitFor(() => expect(types.getByText('Services')).toBeTruthy())
    expect(types.getByText('Total sales')).toBeTruthy()

    const history = within(screen.getByRole('region', { name: 'History' }))
    // The table keeps a hidden copy of its cells for sizing; the accessible table is the one users see.
    const table = await waitFor(() => within(history.getByRole('table')))
    await waitFor(() => expect(table.getByText('INV-1')).toBeTruthy())
    expect(table.getByText('INV-2')).toBeTruthy()
    expect(table.getAllByRole('row')).toHaveLength(3) // header + two orders
    expect(table.getByText('Received')).toBeTruthy()
    expect(table.getByText('Unpaid')).toBeTruthy()
    expect(history.getByText('Export CSV')).toBeTruthy()
    expect(history.getByText('Export PDF')).toBeTruthy()
    expect(screen.getByLabelText('Period')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Profit and loss' })).getByText('Estimated profit (88.9% margin)')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Cash flow' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Receivables' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Payables' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Returns and complaints' })).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Expenses' })).getAllByText('No expenses in this period').length).toBeGreaterThan(0)
  })
})
