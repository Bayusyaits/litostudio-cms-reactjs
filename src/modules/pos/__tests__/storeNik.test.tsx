import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@litostudio/ui-cms'
import type { PosQuote, PosSale, PosSettings } from '@litostudio/ui-cms'
import { CartPanel } from '../components/CartPanel'
import { Receipt } from '../components/Receipt'
import { downloadBlob } from '@/lib/utils'
import { cartData, usePosCart, toCartInput } from '../posCart'

vi.mock('@/lib/utils', async (orig) => ({ ...(await orig<typeof import('@/lib/utils')>()), downloadBlob: vi.fn() }))
vi.mock('@/services/shipping-origins.service', () => ({
  shippingOriginsService: {
    getList: vi.fn(async () => [
      { id: 's1', label: 'Toko Pusat', address_line: 'Jl. Merdeka 1', contact_phone: '021555', is_default: true },
      { id: 's2', label: 'Toko Dua', address_line: 'Jl. Kedua 2', contact_phone: null, is_default: false },
    ]),
  },
}))

const quote: PosQuote = {
  points_to_earn: 0, lines: [{ name: 'Tea', quantity: 1, unit_price: 20_000, total_price: 20_000 }],
  totals: { subtotal: 20_000, bundle_discount: 0, promo_discount: 0, manual_discount: 0, offer_discount: 0, discount_amount: 0, tax_rate: 0, tax_inclusive: true, tax_amount: 0, total: 20_000 },
  promos: [], offers: [], promo_errors: [], problems: [],
}
const cart = () => usePosCart.getState()

function panel() {
  cart().add({ key: 'p:', product_id: 'p', name: 'Tea', price: 20_000, quantity: 1, stock: null })
  render(
    <ToastProvider><QueryClientProvider client={new QueryClient()}>
      <CartPanel siteId="site" isManager={false} orderTypes={['walk_in']} loyalty={false} method="cash" onMethod={() => {}} quote={quote} pricing={false} quoteError={null} busy={false}
        onCharge={() => {}} onNewOrder={() => {}} onDiscard={() => {}} onClose={() => {}} />
    </QueryClientProvider></ToastProvider>,
  )
}
const charge = () => screen.getByRole('button', { name: /^Charge / }) as HTMLButtonElement

beforeEach(() => { cleanup(); cart().openSite('other'); cart().openSite('site') })

describe('store on the till', () => {
  it('shows the website\'s default store with its address and phone, and sells for the one picked', async () => {
    panel()
    expect(await screen.findByDisplayValue('Toko Pusat')).toBeTruthy()
    expect(screen.getByText(/Jl\. Merdeka 1 · 021555/)).toBeTruthy()
    cart().setStore('s2')
    cleanup(); panel()
    expect(await screen.findByDisplayValue('Toko Dua')).toBeTruthy()
    cart().clear()
    expect(cart().storeId).toBe('s2') // the till stays on its store after a sale
    cart().openSite('another-site')
    expect(cart().storeId).toBeUndefined()
  })
})

describe('national ID', () => {
  it('takes digits only, blocks charging until it is 16 digits, and keeps it out of quotes and open bills', () => {
    panel()
    const nik = screen.getByLabelText('Customer NIK') as HTMLInputElement
    fireEvent.change(nik, { target: { value: '32-73ab0101' } })
    expect(nik.value).toBe('32730101')
    expect(screen.getByText('NIK must be 16 digits.')).toBeTruthy()
    expect(charge().disabled).toBe(true)
    fireEvent.change(nik, { target: { value: '3273010101900001' } })
    expect(charge().disabled).toBe(false)
    // Not part of what is priced, and not what an open bill saves.
    expect(JSON.stringify(toCartInput('site', cartData(cart())))).not.toContain('3273010101900001')
    cart().update({ customer: { ...cart().customer, name: 'Budi' } })
    expect(toCartInput('site', cartData(cart())).customer).toEqual({ name: 'Budi' })
  })

  it('may be left empty', () => {
    panel()
    expect(charge().disabled).toBe(false)
  })
})

const withToast = (ui: React.ReactElement) => <ToastProvider>{ui}</ToastProvider>

describe('receipt', () => {
  const sale = (metadata: PosSale['metadata']): PosSale => ({
    id: 'o1', status: 'completed', payment_status: 'paid', subtotal: 20_000, discount_amount: 0, tax_amount: 0, total_amount: 20_000, payment_method: 'cash',
    created_at: '2026-12-21T03:00:00Z', customer_name: 'Budi Santoso', customer_email: null, customer_phone: '0812', metadata,
    order_items: [{ name: 'Tea', quantity: 1, unit_price: 20_000, total_price: 20_000 }],
  })
  const settings = { paper_width: 80 } as PosSettings

  it('prints the store, its address and phone, the customer\'s full name and a masked NIK', () => {
    render(withToast(<Receipt siteName="Lito" settings={settings} sale={sale({
      store: { id: 's1', name: 'Toko Pusat', address: 'Jl. Merdeka 1, Bandung, 40111', phone: '021555', contact: null },
      customer_nik: '3273010101900001', receipt_no: 'POS-1',
    })} />))
    const paper = within(document.querySelector('.cms-card') as HTMLElement)
    expect(paper.getByText('Toko Pusat')).toBeTruthy()
    expect(paper.getByText('Jl. Merdeka 1, Bandung, 40111')).toBeTruthy()
    expect(paper.getByText('Tel. 021555')).toBeTruthy()
    expect(paper.getByText(/Budi Santoso/)).toBeTruthy()
    expect(paper.getByText(/3273\*{8}0001/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('3273010101900001')
  })

  it('prints the cashier name and staff ID number, and leaves the staff line out when there is none', () => {
    render(withToast(<Receipt siteName="Lito" settings={settings} sale={sale({ served_by: 'Rina Staff', staff_number: 'STF-007', receipt_no: 'POS-3' })} />))
    const paper = within(document.querySelector('.cms-card') as HTMLElement)
    expect(paper.getByText(/Rina Staff/)).toBeTruthy()
    expect(paper.getByText(/STF-007/)).toBeTruthy()
    cleanup()
    render(withToast(<Receipt siteName="Lito" settings={settings} sale={sale({ served_by: 'Rina Staff', receipt_no: 'POS-4' })} />))
    expect(within(document.querySelector('.cms-card') as HTMLElement).queryByText('Staff ID')).toBeNull()
  })

  it('downloads a real PDF named after the receipt', async () => {
    render(withToast(<Receipt siteName="Lito" settings={settings} sale={sale({ served_by: 'Rina Staff', staff_number: 'STF-007', receipt_no: 'POS-5', store: { id: 's1', name: 'Toko Pusat', address: 'Jl. Merdeka 1', phone: '021555', contact: null } })} />))
    fireEvent.click(screen.getByRole('button', { name: /download pdf/i }))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalled())
    const [blob, name] = vi.mocked(downloadBlob).mock.calls[0]!
    expect(name).toBe('receipt-POS-5.pdf')
    expect((blob as Blob).type).toBe('application/pdf')
    const head = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText((blob as Blob).slice(0, 5)) })
    expect(head).toBe('%PDF-')
  })

  it('prints no store or NIK lines when the sale has none', () => {
    render(withToast(<Receipt siteName="Lito" settings={settings} sale={sale({ store: null, receipt_no: 'POS-2' })} />))
    const paper = within(document.querySelector('.cms-card') as HTMLElement)
    expect(paper.queryByText(/Tel\./)).toBeNull()
    expect(paper.queryByText('NIK')).toBeNull()
  })
})
