import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { priceLabel, entitlementLabel } from '@litostudio/ui-cms'

const api = vi.hoisted(() => ({
  update: vi.fn(), installed: vi.fn(), catalog: vi.fn(), purchase: vi.fn(), invoices: vi.fn(), entitlements: vi.fn(), pay: vi.fn(), setCancelAtPeriodEnd: vi.fn(), config: vi.fn(),
}))
vi.mock('@litostudio/ui-cms', async (orig) => ({
  ...(await orig<object>()),
  addonBillingService: api,
  planPaymentService: { getConfig: api.config },
}))
vi.mock('@/services/addon.service', () => ({ addonService: { listOrgAddons: api.installed, update: api.update } }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: { org_id: 'o1' } }) }))
import AddonStore from '../AddonStore'

const item = { key: 'multi_language', name: 'Multi language', category: null, billing_model: 'recurring' as const, monthly: 20_000, yearly: 200_000, setup_fee: 0 }
const wrap = (canManage = true) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AddonStore canManage={canManage} /></QueryClientProvider>)

beforeEach(() => {
  cleanup(); Object.values(api).forEach((f) => f.mockReset())
  api.catalog.mockResolvedValue({ currency: 'IDR', items: [item] })
  api.installed.mockResolvedValue([]); api.invoices.mockResolvedValue([]); api.entitlements.mockResolvedValue([])
  api.config.mockResolvedValue({ methods: { va: true, bank_transfer: true }, bank_account: null })
})

describe('price and status wording', () => {
  it('shows rupiah, and dollars only when the server sent them', () => {
    expect(priceLabel(item, 'monthly', 'IDR')).toBe('Rp 20.000 / month')
    expect(priceLabel(item, 'yearly', 'IDR')).toBe('Rp 200.000 / year')
    expect(priceLabel({ ...item, usd: { monthly: 125, yearly: 1250, setup_fee: 0 } }, 'monthly', 'USD')).toBe('$1.25 / month')
    expect(priceLabel(item, 'monthly', 'USD')).toBe('Rp 20.000 / month')
  })
  it('a one-time product has no period', () => {
    expect(priceLabel({ ...item, billing_model: 'one_time', monthly: 100_000 }, 'monthly', 'IDR')).toBe('Rp 100.000')
  })
  it('says plainly what a status means', () => {
    expect(entitlementLabel({ status: 'GRACE_PERIOD', expires_at: null, cancel_at_period_end: false })).toMatch(/overdue/)
    expect(entitlementLabel({ status: 'PENDING_PAYMENT', expires_at: null, cancel_at_period_end: false })).toMatch(/Waiting for payment/)
  })
})

describe('AddonStore', () => {
  it('buys the chosen add-ons with one checkout key, and nothing without a choice', async () => {
    api.purchase.mockResolvedValue({ id: 'i1' })
    wrap()
    const button = await screen.findByRole('button', { name: 'Choose add-ons' })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(await screen.findByLabelText('Add Multi language'))
    fireEvent.click(screen.getByRole('button', { name: /Continue with 1 add-on/ }))
    await waitFor(() => expect(api.purchase).toHaveBeenCalledTimes(1))
    expect(api.purchase.mock.calls[0]![0]).toEqual([{ key: 'multi_language', period: 'monthly' }])
    expect(typeof api.purchase.mock.calls[0]![1]).toBe('string')
  })
  it('shows the server\'s reason when a purchase is refused', async () => {
    api.purchase.mockRejectedValue(new Error('multi_language is already active on this workspace.'))
    wrap()
    fireEvent.click(await screen.findByLabelText('Add Multi language'))
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/already active/)
  })
  it('a member sees the workspace\'s add-ons but cannot buy or pay', async () => {
    api.installed.mockResolvedValue([{ id: 'a1', enabled: true, addons: { slug: 'search', name: 'Site search', tier: 'builtin' } }])
    wrap(false)
    expect(await screen.findByText('Site search')).toBeTruthy()
    await screen.findByText('Multi language')
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(api.invoices).not.toHaveBeenCalled()
  })
  it('the owner switches built-in add-ons; plan ones have no switch', async () => {
    api.installed.mockResolvedValue([
      { id: 'a1', enabled: true, addons: { slug: 'search', name: 'Site search', tier: 'builtin' } },
      { id: 'a2', enabled: true, addons: { slug: 'live_chat', name: 'Live chat', tier: 'marketplace' } },
    ])
    api.update.mockResolvedValue({ warnings: [] })
    wrap()
    fireEvent.click(await screen.findByRole('button', { name: 'Turn off Site search' }))
    await waitFor(() => expect(api.update).toHaveBeenCalledWith('o1', 'a1', { enabled: false }))
    expect(screen.queryByRole('button', { name: /Live chat/ })).toBeNull()
  })
  it('lets the owner pay an open invoice', async () => {
    api.invoices.mockResolvedValue([{ id: 'i1', number: 'BIL-1', status: 'open', total: 20_000, tax: 0, subtotal: 20_000, kind: 'purchase', due_at: '2027-01-01' }])
    api.pay.mockResolvedValue({ payment_url: null })
    wrap()
    fireEvent.click(await screen.findByRole('button', { name: 'Pay by bank transfer' }))
    await waitFor(() => expect(api.pay).toHaveBeenCalledWith('i1', 'bank_transfer'))
  })
})
