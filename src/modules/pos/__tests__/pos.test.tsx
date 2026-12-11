import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@litostudio/ui-cms'
import type { PosCatalog, PosProduct, PosQuote } from '@litostudio/ui-cms'
import { CartPanel } from '../components/CartPanel'
import { Catalog } from '../components/Catalog'
import { PackageModal } from '../components/PackageModal'
import { PaymentModal } from '../components/PaymentModal'
import { addLines, billLabel, filterProducts, findByCode, needsChoices, productLine, reorderLines, toCartInput, unsaved, usePosCart } from '../posCart'

const product = (over: Partial<PosProduct> = {}): PosProduct => ({
  id: 'p1', name: 'Camera', type: 'product', sku: 'CAM-1', barcode: '8990001', image: null, category_id: 'c1', price: 100_000,
  stock: 2, variants: [], booking: null, related: [], offer: null, ...over,
})
const shirt = product({
  id: 'p2', name: 'Shirt', sku: null, barcode: null, category_id: null, stock: null,
  variants: [{ id: 'v1', name: 'Large', sku: 'SH-L', barcode: null, price: 80_000, stock: 0 }],
})
const catalog: PosCatalog = {
  loyalty: true,
  business: { type: 'fnb', organization_type: 'fnb', order_types: ['dine_in', 'takeaway', 'delivery'] },
  categories: [{ id: 'c1', name: 'Gear', image_url: null }],
  collections: [{ id: 'k1', name: 'Summer', product_ids: ['p2'] }],
  products: [product(), shirt],
}
const cart = () => usePosCart.getState()

beforeEach(() => {
  cleanup()
  cart().openSite('other')
  cart().openSite('site')
})

describe('basket', () => {
  it('merges the same item and never goes past the stock', () => {
    expect(cart().add(productLine(product())!)).toBeNull()
    expect(cart().add(productLine(product(), undefined, 1, { note: 'gift' })!)).toBeNull()
    expect(cart().add(productLine(product())!)).toBe('Only 2 left of Camera')
    expect(cart().lines).toHaveLength(2)
    cart().setQuantity(cart().lines[0]!.key, 50)
    expect(cart().lines[0]!.quantity).toBe(1)
  })

  it('gives a changed basket a new sale id and empties it on another website', () => {
    const first = cart().saleId
    cart().add(productLine(product())!)
    expect(cart().saleId).not.toBe(first)
    cart().openSite('site')
    expect(cart().lines).toHaveLength(1)
    cart().openSite('second')
    expect(cart().lines).toHaveLength(0)
  })

  it('sends products by id and custom items by name, without empty fields', () => {
    cart().add(productLine(product())!)
    cart().add({ key: 'custom:1', name: 'Wrap', price: 5000, quantity: 1, stock: null })
    const body = toCartInput('site', cart())
    expect(body.items[0]).toMatchObject({ product_id: 'p1', variant_id: null, quantity: 1 })
    expect(body.items[1]).toMatchObject({ name: 'Wrap', unit_price: 5000 })
    expect(body.customer).toBeUndefined()
    expect(body.discount).toBeUndefined()
    expect(body.items[0]).toHaveProperty('unit_price', undefined)
    expect(body.promo_codes).toBeUndefined()
  })

  it('finds items by exact code and by collection, category and stock', () => {
    expect(findByCode(catalog.products, 'sh-l')).toEqual({ product: shirt, variantId: 'v1' })
    expect(findByCode(catalog.products, '8990001')?.product.id).toBe('p1')
    expect(findByCode(catalog.products, 'CAM')).toBeNull()
    const filter = { q: '', type: 'all' as const, group: '', inStock: false }
    expect(filterProducts(catalog, { ...filter, group: 'collection:k1' }).map((p) => p.id)).toEqual(['p2'])
    expect(filterProducts(catalog, { ...filter, group: 'category:c1' }).map((p) => p.id)).toEqual(['p1'])
    expect(filterProducts(catalog, { ...filter, inStock: true }).map((p) => p.id)).toEqual(['p1'])
  })

  it('asks for choices only when there is something to choose', () => {
    expect(needsChoices(product())).toBe(false)
    expect(needsChoices(shirt)).toBe(true)
    expect(needsChoices(product({ type: 'service', related: [{ id: 'p2', required: true, discount_percent: 0 }] }))).toBe(true)
  })
})

const quote: PosQuote = {
  points_to_earn: 0,
  lines: [{ name: 'Camera', quantity: 1, unit_price: 100_000, total_price: 100_000 }],
  totals: { subtotal: 100_000, bundle_discount: 0, promo_discount: 0, manual_discount: 0, offer_discount: 0, discount_amount: 0, tax_rate: 11, tax_inclusive: false, tax_amount: 11_000, total: 111_000 },
  promos: [], offers: [], promo_errors: [], problems: [],
}

function panel(props: Partial<React.ComponentProps<typeof CartPanel>> = {}) {
  cart().add(productLine(product())!)
  render(
    <ToastProvider><QueryClientProvider client={new QueryClient()}>
      <CartPanel siteId="site" isManager={false} orderTypes={['dine_in', 'takeaway']} loyalty method="cash" onMethod={() => {}} quote={quote} pricing={false} quoteError={null} busy={false}
        onCharge={() => {}} onNewOrder={() => {}} onDiscard={() => {}} onClose={() => {}} {...props} />
    </QueryClientProvider></ToastProvider>,
  )
}
const charge = () => screen.getByRole('button', { name: /^(Charge |Pricing)/ }) as HTMLButtonElement

describe('basket panel', () => {
  it('has no manual discount, and only an admin adds a custom item', () => {
    panel()
    expect(screen.queryByLabelText('Discount value')).toBeNull()
    expect(screen.queryByLabelText('Custom item name')).toBeNull()
    expect(charge().disabled).toBe(false)
    expect(charge().textContent).toContain('111.000')
    cleanup()
    cart().clear()
    panel({ isManager: true })
    expect(screen.getByLabelText('Custom item name')).toBeTruthy()
  })

  it('sends a price typed by the cashier, and goes back to the shelf price', () => {
    panel()
    fireEvent.click(screen.getByRole('button', { name: 'Change price of Camera' }))
    const input = screen.getByLabelText('New price of Camera')
    fireEvent.change(input, { target: { value: '90000' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(toCartInput('site', cart()).items[0]).toMatchObject({ unit_price: 90_000 })
    cart().setPrice(cart().lines[0]!.key, undefined)
    expect(toCartInput('site', cart()).items[0]!.unit_price).toBeUndefined()
  })

  it('keeps a note on an item, and puts variants of one product together', () => {
    const two = product({ id: 'p3', name: 'Cup', variants: [
      { id: 's', name: 'Small', sku: null, barcode: null, price: 10_000, stock: null },
      { id: 'l', name: 'Large', sku: null, barcode: null, price: 12_000, stock: null },
    ] })
    cart().add(productLine(two, 's')!)
    cart().add(productLine(two, 'l')!)
    panel()
    expect(screen.getAllByRole('button', { name: /Hide details/ })).toHaveLength(2)
    expect(screen.getByText('Small')).toBeTruthy()
    expect(screen.getByText('Large')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Note for Cup - Large'), { target: { value: 'less ice' } })
    expect(cart().lines.find((l) => l.variant_id === 'l')?.note).toBe('less ice')
  })

  it('does not charge while pricing or when the server reports a problem', () => {
    panel({ pricing: true })
    expect(charge().disabled).toBe(true)
    cleanup()
    cart().clear()
    panel({ quote: { ...quote, problems: [{ index: 0, message: 'Camera: choose a date' }] } })
    expect(charge().disabled).toBe(true)
    expect(screen.getByRole('alert').textContent).toBe('Camera: choose a date')
  })
})

describe('payment', () => {
  const pay = () => {
    const onConfirm = vi.fn()
    render(<PaymentModal total={111_000} busy={false} onConfirm={onConfirm} onClose={() => {}} />)
    return onConfirm
  }
  const type = (value: string) => fireEvent.change(screen.getByLabelText('Amount received'), { target: { value } })

  it('shows change for cash', () => {
    const onConfirm = pay()
    type('150000')
    expect(screen.getByText('Change')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /complete sale/ }))
    expect(onConfirm).toHaveBeenCalledWith([{ method: 'cash', amount: 150_000 }])
  })

  it('splits a payment over two methods', () => {
    const onConfirm = pay()
    type('50000')
    fireEvent.click(screen.getByRole('button', { name: /then the rest/ }))
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'QRIS' }))
    fireEvent.click(screen.getByRole('button', { name: /complete sale/ }))
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Payment received' }))
    expect(onConfirm).toHaveBeenCalledWith([{ method: 'cash', amount: 50_000 }, { method: 'qris', amount: 61_000 }])
  })

  it('refuses more than the amount due unless it is cash', () => {
    pay()
    fireEvent.click(screen.getByRole('button', { name: 'Card machine' }))
    type('200000')
    expect((screen.getByRole('button', { name: /complete sale/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('records nothing when the cashier says the card payment failed', () => {
    const onConfirm = vi.fn()
    const onFailed = vi.fn()
    render(<PaymentModal total={50_000} busy={false} initialMethod="card" onConfirm={onConfirm} onFailed={onFailed} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /complete sale/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Payment failed' }))
    expect(onFailed).toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('completes a free sale with no payment', () => {
    const onConfirm = vi.fn()
    render(<PaymentModal total={0} busy={false} onConfirm={onConfirm} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Complete free sale' }))
    expect(onConfirm).toHaveBeenCalledWith([])
  })
})

describe('open bills and order types', () => {
  const hold = () => ({ id: 'h1', label: 'Table 4', created_at: '', updated_at: 'v1', cart: { lines: [productLine(product())!], table: '4', fulfillment: 'dine_in' } })

  it('opens a bill, knows when it changed, and refuses an unreadable one', () => {
    expect(cart().openBill(hold())).toBe(true)
    expect(cart().table).toBe('4')
    expect(billLabel(cart())).toBe('Table 4')
    expect(unsaved(cart())).toBe(false)
    cart().setQuantity(cart().lines[0]!.key, 2)
    expect(unsaved(cart())).toBe(true)
    expect(cart().bill?.id).toBe('h1')
    cart().clear()
    expect(cart().bill).toBeNull()
    expect(cart().openBill({ ...hold(), cart: {} })).toBe(false)
  })

  it('sends the table only for dine in', () => {
    cart().openBill(hold())
    expect(toCartInput('site', cart()).table).toBe('4')
    cart().update({ fulfillment: 'takeaway' })
    expect(toCartInput('site', cart()).table).toBeUndefined()
  })

  it('offers the order types it is given, with a table for dine in', () => {
    panel()
    expect(screen.getByRole('button', { name: 'Dine in' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Delivery' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Table number'), { target: { value: '7' } })
    expect(screen.getByText('T-7')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Take away' }))
    expect(screen.queryByLabelText('Table number')).toBeNull()
  })

  it('shows the offer price on a card, and a stepper once it is in the basket', () => {
    const discounted = product({ offer: { name: '10% off', price: 90_000, percent: 10 } })
    render(<Catalog catalog={{ ...catalog, products: [discounted] }} onPick={(p) => cart().add(productLine(p)!)} onScanCamera={() => {}} />)
    expect(screen.getByText('10% off')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add Camera' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add one more Camera' }))
    expect(cart().lines[0]!.quantity).toBe(2)
  })
})

describe('categories and members', () => {
  it('has a tile for items without a category, and filters by it', () => {
    render(<Catalog catalog={catalog} onPick={() => {}} onScanCamera={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: /^Other/ }))
    expect(screen.getByText('Shirt')).toBeTruthy()
    expect(screen.queryByText('Camera')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Gear/ }))
    expect(screen.getByText('Camera')).toBeTruthy()
  })

  it('buys a past order again at today’s prices, naming what cannot be repeated', () => {
    const item = (over: object) => ({ name: 'Camera', quantity: 2, unit_price: 1, total_price: 2, ...over })
    const result = reorderLines([item({ product_id: 'p1', metadata: { note: 'gift' } }), item({ name: 'Gone', product_id: 'nope' }), item({ name: 'Wrap', product_id: null })], catalog.products)
    expect(result.lines).toMatchObject([{ product_id: 'p1', quantity: 2, price: 100_000, note: 'gift' }])
    expect(result.skipped).toEqual(['Gone', 'Wrap'])
  })

  it('hides sold-out items only when asked, otherwise shows them disabled', () => {
    const gone = product({ id: 'p9', name: 'Lens', category_id: null, stock: 0 })
    render(<Catalog catalog={{ ...catalog, products: [product(), gone] }} onPick={() => {}} onScanCamera={() => {}} />)
    expect((screen.getByRole('button', { name: 'Add Lens' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByLabelText('In stock only'))
    expect(screen.queryByText('Lens')).toBeNull()
  })
})

describe('packages', () => {
  const pack = { id: 'k1', name: 'Summer', products: [product(), { ...shirt, variants: [
    { id: 's', name: 'Small', sku: null, barcode: null, price: 70_000, stock: null },
    { id: 'l', name: 'Large', sku: null, barcode: null, price: 80_000, stock: null },
  ] }] }

  it('asks for the variants, allows several, and adds everything at once', () => {
    const onAdd = vi.fn()
    render(<PackageModal pack={pack} onAdd={onAdd} onClose={() => {}} />)
    const add = screen.getByRole('button', { name: /^Add to order/ }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'More Shirt Small' }))
    fireEvent.click(screen.getByRole('button', { name: 'More Shirt Large' }))
    fireEvent.click(screen.getByRole('button', { name: 'More Shirt Large' }))
    fireEvent.click(add)
    expect(onAdd.mock.calls[0]![0]).toMatchObject([
      { product_id: 'p1', quantity: 1 }, { variant_id: 's', quantity: 1 }, { variant_id: 'l', quantity: 2 },
    ])
  })

  it('adds a package whole or not at all', () => {
    const line = productLine(product(), undefined, 2)!
    expect(addLines([line], [productLine(product())!])).toEqual({ error: 'Only 2 left of Camera' })
    expect(addLines([], [line])).toMatchObject({ lines: [{ quantity: 2 }] })
  })
})

