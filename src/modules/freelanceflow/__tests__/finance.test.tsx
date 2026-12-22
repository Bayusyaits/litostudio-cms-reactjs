import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { show, http } = vi.hoisted(() => ({ show: vi.fn(), http: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))
vi.mock('@litostudio/ui-cms', () => ({
  http,
  formatDateTime: (v: string | Date | null | undefined) => (v ? new Date(v).toISOString().slice(0, 10) : ''),
  useToast: () => ({ show }),
  getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : 'error'),
  DataTable: ({ data, columns, emptyTitle }: { data: Record<string, unknown>[]; columns: { key: string; render?: (r: never) => React.ReactNode }[]; emptyTitle: string }) => (
    data.length === 0 ? <p>{emptyTitle}</p> : <table><tbody>{data.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r as never) : null}</td>)}</tr>)}</tbody></table>
  ),
}))

import { freelanceflowService } from '@/services/freelanceflow.service'
import { FinanceTab } from '../FinanceTab'

const finance = (o: Record<string, unknown> = {}) => ({
  balance: { available: 360000, pending: 900000, paid_out: 150000 },
  ledger: [{ id: 'l1', project_id: null, order_id: null, entry_type: 'earning', amount: 1000000, currency: 'IDR', available_at: '2020-01-01T00:00:00Z', created_at: '2020-01-01T00:00:00Z' }],
  payouts: [{ id: 'p1', amount: 150000, currency: 'IDR', status: 'requested', bank_ref: null, note: null, requested_at: '2020-01-02T00:00:00Z', paid_at: null },
            { id: 'p2', amount: 50000, currency: 'IDR', status: 'paid', bank_ref: 'BCA-1', note: null, requested_at: '2020-01-01T00:00:00Z', paid_at: '2020-01-03T00:00:00Z' }],
  has_payout_account: true, rules: { commission_percent: 10, payout_hold_days: 7, payout_min: 100000 }, ...o,
})
const renderTab = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FinanceTab siteId="s1" /></QueryClientProvider>)

describe('freelanceflowService finance', () => {
  beforeEach(() => vi.clearAllMocks())
  it('loads finance for one site', async () => {
    http.get.mockResolvedValue({ data: finance() })
    await freelanceflowService.getFinance('s1')
    expect(http.get).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/finance?site_id=s1')
  })
  it('requests a payout with only the site and amount (the server decides eligibility)', async () => {
    http.post.mockResolvedValue({ data: { id: 'p' } })
    await freelanceflowService.requestPayout('s1', 150000)
    expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/finance/payouts', { site_id: 's1', amount: 150000 })
  })
})

describe('FinanceTab', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows balances and the platform rules from the server', async () => {
    http.get.mockResolvedValue({ data: finance() })
    renderTab()
    expect(await screen.findByText(/Platform commission 10%/)).toBeTruthy()
    expect(screen.getByText(/held 7 day/)).toBeTruthy()
    expect(screen.getByText(/360\.000/)).toBeTruthy()
    expect(screen.getByText(/900\.000/)).toBeTruthy()
  })

  it('disables the request button until an amount is entered, then posts it', async () => {
    http.get.mockResolvedValue({ data: finance() })
    http.post.mockResolvedValue({ data: { id: 'p3' } })
    renderTab()
    const btn = await screen.findByRole('button', { name: 'Request payout' })
    expect((btn as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Payout amount'), { target: { value: '200000' } })
    expect((btn as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(btn)
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/finance/payouts', { site_id: 's1', amount: 200000 }))
  })

  it('blocks requests and says why when the site has no payout account', async () => {
    http.get.mockResolvedValue({ data: finance({ has_payout_account: false }) })
    renderTab()
    expect(await screen.findByText(/Add a payout bank account/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Payout amount'), { target: { value: '200000' } })
    expect((screen.getByRole('button', { name: 'Request payout' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('only a requested payout can be cancelled', async () => {
    http.get.mockResolvedValue({ data: finance() })
    http.post.mockResolvedValue({ data: { id: 'p1' } })
    renderTab()
    const cancel = await screen.findAllByRole('button', { name: 'Cancel' })
    expect(cancel).toHaveLength(1)
    fireEvent.click(cancel[0]!)
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/finance/payouts/p1/cancel', {}))
  })

  it('shows the server message when a request is refused', async () => {
    http.get.mockResolvedValue({ data: finance() })
    http.post.mockRejectedValue(new Error('That is more than your available balance'))
    renderTab()
    fireEvent.change(await screen.findByLabelText('Payout amount'), { target: { value: '999999999' } })
    fireEvent.click(screen.getByRole('button', { name: 'Request payout' }))
    await waitFor(() => expect(show).toHaveBeenCalledWith({ message: 'That is more than your available balance', variant: 'error' }))
  })

  it('shows an error instead of a blank page when the load fails', async () => {
    http.get.mockRejectedValue(new Error('boom'))
    renderTab()
    expect((await screen.findByRole('alert')).textContent).toBe('boom')
  })
})
