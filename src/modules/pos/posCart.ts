// The basket of the till. Money shown after pricing always comes from the server (/pos/quote).
import { create } from 'zustand'
import type { PosBooking, PosCartInput, PosCatalog, PosCustomer, PosDelivery, PosFulfillment, PosHold, PosProduct, PosSale } from '@litostudio/ui-cms'

export interface CartLine {
  key: string
  product_id?: string
  variant_id?: string | null
  name: string
  /** Without the variant, for grouping. */
  productName?: string
  variantName?: string
  /** Shelf price, shown until the server has priced the basket. */
  price: number
  quantity: number
  /** A price typed by the cashier, sent instead of the shelf price. */
  customPrice?: number
  /** null = not tracked. */
  stock: number | null
  image?: string | null
  note?: string
  booking?: PosBooking
}
export interface CartData {
  lines: CartLine[]
  customer: { name: string; email: string; phone: string; points: number | null; /** National ID. Kept out of quotes and drafts; sent only with the sale. */ nik?: string }
  /** Unset = the first order type of this business. */
  fulfillment?: PosFulfillment
  table: string
  promoCodes: string[]
  /** Set when a courier takes a delivery order. */
  delivery?: PosDelivery
}

export const EMPTY_CART: CartData = {
  lines: [],
  customer: { name: '', email: '', phone: '', points: null, nik: '' },
  fulfillment: undefined,
  table: '',
  promoCodes: [],
  delivery: undefined,
}

const itemKey = (l: Pick<CartLine, 'product_id' | 'variant_id'>) => `${l.product_id}:${l.variant_id ?? ''}`

/** Units of one product or variant already in the basket, over all its lines. */
export const unitsInCart = (lines: CartLine[], line: Pick<CartLine, 'product_id' | 'variant_id'>, except?: string) =>
  lines.filter((l) => l.product_id && l.key !== except && itemKey(l) === itemKey(line)).reduce((s, l) => s + l.quantity, 0)

/** Adds a line, merging equal ones. Bookings stay separate, one per line. Returns an error instead of overselling. */
export function addLine(lines: CartLine[], line: CartLine): { lines: CartLine[] } | { error: string } {
  if (line.stock !== null && unitsInCart(lines, line) + line.quantity > line.stock) {
    return { error: line.stock <= 0 ? `${line.name} is out of stock` : `Only ${line.stock} left of ${line.name}` }
  }
  const same = line.booking ? undefined : lines.find((l) => l.key === line.key)
  return { lines: same ? lines.map((l) => (l === same ? { ...l, quantity: l.quantity + line.quantity } : l)) : [...lines, line] }
}

interface CartState extends CartData {
  siteId: string | null
  /** Sent with the sale so a retry cannot record it twice. A changed basket is a new sale. */
  saleId: string
  /** Stays the same while one order is worked on, so a save that returns late is not put on another. */
  draftKey: string
  /** The open bill in the basket, and the sale id it was opened with (to tell whether it changed). */
  bill: { id: string; updated_at: string; saleId: string } | null
  /** The shop the till sells for (a shipping origin). Unset = the website's default one. Stays after a sale. */
  storeId?: string
  setStore: (id: string | undefined) => void
  openBill: (hold: PosHold) => boolean
  /** Empties the basket when the till moves to another website. */
  openSite: (siteId: string) => void
  add: (line: CartLine) => string | null
  update: (patch: Partial<CartData>) => void
  setQuantity: (key: string, quantity: number) => void
  setNote: (key: string, note: string) => void
  /** undefined = back to the shelf price. */
  setPrice: (key: string, price: number | undefined) => void
  remove: (key: string) => void
  clear: () => void
}

const newId = () => crypto.randomUUID()

export const usePosCart = create<CartState>((set, get) => {
  const change = (patch: Partial<CartData>) => set({ ...patch, saleId: newId() })
  return {
    ...EMPTY_CART,
    siteId: null,
    saleId: newId(),
    draftKey: newId(),
    bill: null,
    storeId: undefined,
    setStore: (storeId) => set({ storeId }),
    openSite: (siteId) => { if (get().siteId !== siteId) set({ ...EMPTY_CART, siteId, saleId: newId(), draftKey: newId(), bill: null, storeId: undefined }) },
    openBill: (hold) => {
      const data = hold.cart as Partial<CartData> | null
      if (!Array.isArray(data?.lines)) return false
      const saleId = newId()
      set({ ...EMPTY_CART, ...cartData({ ...EMPTY_CART, ...data } as CartData), saleId, draftKey: newId(), bill: { id: hold.id, updated_at: hold.updated_at, saleId } })
      return true
    },
    add: (line) => {
      const result = addLine(get().lines, line)
      if ('error' in result) return result.error
      change({ lines: result.lines })
      return null
    },
    update: change,
    setQuantity: (key, quantity) => change({
      lines: get().lines.map((l) => {
        if (l.key !== key) return l
        const max = l.stock === null ? 999 : Math.max(l.stock - unitsInCart(get().lines, l, l.key), 1)
        return { ...l, quantity: Math.max(1, Math.min(Math.round(quantity) || 1, max)) }
      }),
    }),
    setNote: (key, note) => change({ lines: get().lines.map((l) => (l.key === key ? { ...l, note: note || undefined } : l)) }),
    setPrice: (key, price) => change({ lines: get().lines.map((l) => (l.key === key ? { ...l, customPrice: price } : l)) }),
    remove: (key) => change({ lines: get().lines.filter((l) => l.key !== key) }),
    clear: () => set({ ...EMPTY_CART, bill: null, saleId: newId(), draftKey: newId() }),
  }
})

export const cartData = ({ lines, customer, fulfillment, table, promoCodes, delivery }: CartData): CartData =>
  ({ lines, customer, fulfillment, table, promoCodes, delivery })

/** True when switching to another bill would lose what is in the basket. */
export const unsaved = (s: { lines: CartLine[]; bill: CartState['bill']; saleId: string }) =>
  s.lines.length > 0 && s.bill?.saleId !== s.saleId

export const billLabel = (c: CartData) =>
  (c.table.trim() ? `Table ${c.table.trim()}` : c.customer.name.trim() || `${c.lines.length} item${c.lines.length > 1 ? 's' : ''} · ${c.lines[0]?.name ?? ''}`).slice(0, 120)

export const billItems = (hold: PosHold) =>
  (hold.cart as Partial<CartData> | null)?.lines?.reduce((s, l) => s + l.quantity, 0) ?? 0

/** What /quote and /sales take. */
export function toCartInput(siteId: string, cart: CartData): PosCartInput {
  const { name, email, phone } = cart.customer
  const customer = { name: name.trim() || undefined, email: email.trim() || undefined, phone: phone.trim() || undefined }
  return {
    site_id: siteId,
    items: cart.lines.map((l) => (l.product_id
      ? { product_id: l.product_id, variant_id: l.variant_id ?? null, quantity: l.quantity, note: l.note, booking: l.booking, unit_price: l.customPrice }
      : { name: l.name, unit_price: l.customPrice ?? l.price, quantity: l.quantity, note: l.note })),
    promo_codes: cart.promoCodes.length ? cart.promoCodes : undefined,
    customer: customer.name || customer.email || customer.phone ? customer : undefined,
    fulfillment: cart.fulfillment,
    delivery: cart.fulfillment === 'delivery' ? cart.delivery : undefined,
    table: cart.fulfillment === 'dine_in' && cart.table.trim() ? cart.table.trim() : undefined,
  }
}

export const customerOf = (c: PosCustomer): CartData['customer'] =>
  ({ name: c.name ?? '', email: c.email ?? '', phone: c.phone ?? '', points: c.points, nik: '' })

/** A line for one product (or one of its variants), or null when it has no price. */
export function productLine(product: PosProduct, variantId?: string, quantity = 1, extra: { note?: string; booking?: PosBooking } = {}): CartLine | null {
  const variant = product.variants.find((v) => v.id === variantId)
  const price = variant?.price ?? product.price
  if (price === null) return null
  const base = `${product.id}:${variant?.id ?? ''}`
  return {
    key: extra.booking ? `${base}:${newId()}` : `${base}:${extra.note ?? ''}`,
    product_id: product.id,
    variant_id: variant?.id ?? null,
    name: variant ? `${product.name} - ${variant.name}` : product.name,
    productName: product.name,
    variantName: variant?.name,
    price: Number(price),
    quantity,
    stock: variant ? variant.stock : product.stock,
    image: product.image,
    ...extra,
  }
}

/** The popup is needed only when there is something to choose. */
export const needsChoices = (p: PosProduct) =>
  p.variants.length > 0 || p.booking !== null || (p.type === 'service' && p.related.length > 0)

export const isSoldOut = (p: PosProduct) =>
  p.variants.length ? p.variants.every((v) => v.stock === 0) : p.stock === 0

/** The product whose SKU or barcode is exactly the scanned code. */
export function findByCode(products: PosProduct[], code: string): { product: PosProduct; variantId?: string } | null {
  const wanted = code.trim().toLowerCase()
  if (!wanted) return null
  const is = (v: string | null) => v?.toLowerCase() === wanted
  for (const product of products) {
    const variant = product.variants.find((v) => is(v.sku) || is(v.barcode))
    if (variant) return { product, variantId: variant.id }
    if (is(product.sku) || is(product.barcode)) return { product }
  }
  return null
}

export interface CatalogFilter { q: string; type: 'all' | 'product' | 'service'; group: string; inStock: boolean }

/** `group` is "", "collection:<id>" or "category:<id>". */
export function filterProducts(catalog: PosCatalog, { q, type, group, inStock }: CatalogFilter): PosProduct[] {
  const term = q.trim().toLowerCase()
  const [kind, id] = group.split(':')
  const members = kind === 'collection' ? new Set(catalog.collections.find((c) => c.id === id)?.product_ids ?? []) : null
  return catalog.products.filter((p) =>
    (type === 'all' || p.type === type)
    && (!members || members.has(p.id))
    && (kind !== 'category' || (p.category_id ?? 'none') === id)
    && (!inStock || !isSoldOut(p))
    && (!term || [p.name, p.sku, p.barcode, ...p.variants.flatMap((v) => [v.name, v.sku, v.barcode])].some((s) => s?.toLowerCase().includes(term))))
}

/** Lines of one product together (its variants under one name); custom items stay alone. */
export function groupLines(lines: CartLine[]): { key: string; name: string; image?: string | null; lines: { line: CartLine; index: number }[] }[] {
  const groups = new Map<string, ReturnType<typeof groupLines>[number]>()
  lines.forEach((line, index) => {
    const key = line.product_id ?? line.key
    const group = groups.get(key) ?? { key, name: line.productName ?? line.name, image: line.image, lines: [] }
    group.lines.push({ line, index })
    groups.set(key, group)
  })
  return [...groups.values()]
}

/** The items of a past sale at today's prices and stock; what cannot simply be sold again is named in `skipped`. */
export function reorderLines(items: PosSale['order_items'], products: PosProduct[]): { lines: CartLine[]; skipped: string[] } {
  let lines: CartLine[] = []
  const skipped: string[] = []
  for (const item of items) {
    const product = products.find((p) => p.id === item.product_id)
    const variantId = item.variant_id ?? undefined
    // A booking needs a new date, a removed variant a new choice, and a custom item is not in the catalogue.
    const line = product && !product.booking && (!product.variants.length || product.variants.some((v) => v.id === variantId))
      ? productLine(product, variantId, item.quantity, { note: item.metadata?.note })
      : null
    const added = line ? addLine(lines, line) : null
    if (added && 'lines' in added) lines = added.lines
    else skipped.push(item.name)
  }
  return { lines, skipped }
}

/** Why a product of a package cannot be added from the package, or null. */
export const packageBlock = (p: PosProduct) =>
  (isSoldOut(p) ? 'sold out' : p.booking ? 'needs a date: add it from the menu' : null)

/** Adds every line or none, so a package is never half in the order. */
export function addLines(lines: CartLine[], extra: CartLine[]): { lines: CartLine[] } | { error: string } {
  let next = lines
  for (const line of extra) {
    const result = addLine(next, line)
    if ('error' in result) return result
    next = result.lines
  }
  return { lines: next }
}

export interface Package { id: string; name: string; image?: string | null; products: PosProduct[] }

export const packagesOf = (catalog: PosCatalog): Package[] => catalog.collections.map((c) => ({
  id: c.id, name: c.name, image: c.image,
  products: c.product_ids.flatMap((id) => catalog.products.find((p) => p.id === id) ?? []),
})).filter((c) => c.products.length > 0)
