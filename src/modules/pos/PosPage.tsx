/**
 * Point of Sale — /pos (Enterprise). Flow: find or scan → basket → discount → charge → receipt → next sale.
 * Payments are only recorded here; the cashier takes the money.
 */
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Button, getErrorMessage, posService, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import type { PosProduct, PosSale } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { ChargePanel, Receipt, type Charge } from './PosCheckout'

export interface BasketLine {
  key: string
  product_id?: string
  variant_id?: string | null
  name: string
  price: number
  quantity: number
  /** null = not tracked. */
  stock: number | null
}
export interface Discount { type: 'percent' | 'amount'; value: number }
interface Basket { lines: BasketLine[]; discount: Discount }

const EMPTY: Basket = { lines: [], discount: { type: 'percent', value: 0 } }
const input = 'cms-input w-full'

export function totals({ lines, discount }: Basket) {
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0)
  const off = Math.min(discount.type === 'percent' ? Math.round((subtotal * Math.min(discount.value, 100)) / 100) : discount.value, subtotal)
  return { subtotal, off, total: subtotal - off }
}

/** Held baskets stay on this device, per website. */
function useHeld(siteId: string) {
  const key = `pos-held:${siteId}`
  const [held, setHeld] = useState<Basket[]>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? '[]') as Basket[] } catch { return [] }
  })
  const save = (next: Basket[]) => { setHeld(next); localStorage.setItem(key, JSON.stringify(next)) }
  return { held, save }
}

function Register({ siteId }: { siteId: string }) {
  const toast = useToast()
  const qc = useQueryClient()
  const productsQ = useQuery({ queryKey: ['pos', 'products', siteId], queryFn: () => posService.products(siteId), refetchInterval: 30_000 })
  const summaryQ = useQuery({ queryKey: ['pos', 'summary', siteId], queryFn: () => posService.summary(siteId), refetchInterval: 30_000 })
  const [search, setSearch] = useState('')
  const [picking, setPicking] = useState<PosProduct | null>(null)
  const [basket, setBasket] = useState<Basket>(EMPTY)
  const [custom, setCustom] = useState({ name: '', price: '' })
  const [charging, setCharging] = useState(false)
  const [saleId, setSaleId] = useState(() => crypto.randomUUID())
  const [receipt, setReceipt] = useState<PosSale | null>(null)
  const { held, save } = useHeld(siteId)
  const { subtotal, off, total } = totals(basket)

  const products = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = productsQ.data ?? []
    if (!q) return all
    return all.filter((p) => [p.name, p.sku, p.barcode, ...p.variants.flatMap((v) => [v.sku, v.barcode])].some((s) => s?.toLowerCase().includes(q)))
  }, [productsQ.data, search])

  function add(line: Omit<BasketLine, 'quantity'>) {
    setBasket((b) => {
      const found = b.lines.find((l) => l.key === line.key)
      const quantity = (found?.quantity ?? 0) + 1
      if (line.stock !== null && quantity > line.stock) {
        toast.show({ message: `Only ${line.stock} left of ${line.name}`, variant: 'error' })
        return b
      }
      return { ...b, lines: found ? b.lines.map((l) => (l.key === line.key ? { ...l, quantity } : l)) : [...b.lines, { ...line, quantity }] }
    })
  }

  function pick(product: PosProduct, variantId?: string) {
    if (product.variants.length && !variantId) return setPicking(product)
    const v = product.variants.find((x) => x.id === variantId)
    const price = v?.price ?? product.price
    if (price === null) return toast.show({ message: `${product.name} has no price`, variant: 'error' })
    add({ key: `${product.id}:${v?.id ?? ''}`, product_id: product.id, variant_id: v?.id ?? null, name: v ? `${product.name} - ${v.name}` : product.name, price: Number(price), stock: v ? v.stock : product.stock })
    setPicking(null)
  }

  // A barcode scanner types the code and presses Enter.
  function onEnter() {
    const code = search.trim().toLowerCase()
    if (!code) return
    for (const p of productsQ.data ?? []) {
      const variant = p.variants.find((v) => v.sku?.toLowerCase() === code || v.barcode?.toLowerCase() === code)
      if (variant || p.sku?.toLowerCase() === code || p.barcode?.toLowerCase() === code) {
        pick(p, variant?.id)
        setSearch('')
        return
      }
    }
  }

  const sell = useMutation({
    mutationFn: (charge: Charge) => posService.sell({
      site_id: siteId,
      client_sale_id: saleId,
      items: basket.lines.map((l) => (l.product_id ? { product_id: l.product_id, variant_id: l.variant_id, quantity: l.quantity } : { name: l.name, unit_price: l.price, quantity: l.quantity })),
      discount: basket.discount.value > 0 ? basket.discount : undefined,
      payments: charge.payments,
      customer_name: charge.customerName || undefined,
      customer_email: charge.customerEmail || undefined,
    }),
    onSuccess: (sale) => {
      setReceipt(sale)
      setCharging(false)
      setBasket(EMPTY)
      setSaleId(crypto.randomUUID())
      void qc.invalidateQueries({ queryKey: ['pos'] })
    },
    onError: (e) => toast.show({ message: 'Sale not recorded', description: getErrorMessage(e), variant: 'error' }),
  })

  if (receipt) return <Receipt sale={receipt} onNext={() => setReceipt(null)} />

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="font-display text-2xl text-[var(--text-primary)] m-0">Point of Sale</h1>
        {summaryQ.data && (
          <div className="cms-card px-4 py-2 font-body text-xs text-[var(--text-muted)]">
            Today: <strong className="text-[var(--text-primary)]">{summaryQ.data.sales} sales · {formatIdr(summaryQ.data.total)}</strong>
            {Object.entries(summaryQ.data.by_method).map(([m, v]) => <span key={m}> · {m} {formatIdr(v ?? 0)}</span>)}
            {' · '}<Link to="/orders" className="underline">Orders and refunds</Link>
          </div>
        )}
      </header>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px] items-start">
        <section className="space-y-3" aria-label="Products">
          <input className={input} autoFocus value={search} placeholder="Search by name or SKU, or scan a barcode" aria-label="Search products"
            onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onEnter() }} />
          {picking && (
            <div className="cms-card p-3 space-y-2" role="group" aria-label={`Variants of ${picking.name}`}>
              <div className="flex justify-between font-body text-sm"><strong>{picking.name}</strong><button type="button" className="underline" onClick={() => setPicking(null)}>Close</button></div>
              <div className="flex flex-wrap gap-2">
                {picking.variants.map((v) => (
                  <Button key={v.id} skin="cms" variant="secondary" disabled={v.stock === 0} onClick={() => pick(picking, v.id)}>
                    {v.name} · {formatIdr(Number(v.price ?? 0))}{v.stock !== null && ` · ${v.stock} left`}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {productsQ.isError && <p className="font-body text-sm text-[var(--sev-crit-fg)]">{getErrorMessage(productsQ.error)}</p>}
          {!productsQ.isLoading && !productsQ.isError && products.length === 0 && <p className="font-body text-sm text-[var(--text-muted)]">No published products match.</p>}
          <ul className="m-0 p-0 list-none grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
            {products.map((p) => (
              <li key={p.id}>
                <button type="button" className="cms-card w-full p-2 text-left disabled:opacity-50" disabled={!p.variants.length && p.stock === 0} onClick={() => pick(p)}>
                  {p.image ? <img src={p.image} alt="" className="w-full aspect-square object-cover rounded" /> : <div className="w-full aspect-square rounded bg-[var(--lito-cream-alt)]" />}
                  <div className="font-body text-xs font-semibold mt-1 truncate">{p.name}</div>
                  <div className="font-body text-xs text-[var(--text-muted)]">
                    {p.variants.length ? `${p.variants.length} variants` : `${formatIdr(Number(p.price ?? 0))}${p.stock !== null ? ` · ${p.stock} left` : ''}`}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <aside className="cms-card p-4 space-y-3" aria-label="Basket">
          {basket.lines.length === 0 && <p className="font-body text-sm text-[var(--text-muted)] m-0">The basket is empty.</p>}
          {basket.lines.map((l) => (
            <div key={l.key} className="flex items-center gap-2 font-body text-sm">
              <div className="flex-1 min-w-0"><div className="truncate">{l.name}</div><div className="text-xs text-[var(--text-muted)]">{formatIdr(l.price)}</div></div>
              <input type="number" min={1} max={l.stock ?? 999} value={l.quantity} aria-label={`Quantity of ${l.name}`} className="cms-input w-16"
                onChange={(e) => {
                  const quantity = Math.max(1, Math.min(Number(e.target.value) || 1, l.stock ?? 999))
                  setBasket((b) => ({ ...b, lines: b.lines.map((x) => (x.key === l.key ? { ...x, quantity } : x)) }))
                }} />
              <button type="button" aria-label={`Remove ${l.name}`} onClick={() => setBasket((b) => ({ ...b, lines: b.lines.filter((x) => x.key !== l.key) }))}>✕</button>
            </div>
          ))}

          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault()
            const price = Math.round(Number(custom.price))
            if (!custom.name.trim() || custom.price === '' || price < 0) return
            add({ key: `custom:${crypto.randomUUID()}`, name: custom.name.trim(), price, stock: null })
            setCustom({ name: '', price: '' })
          }}>
            <input className={input} placeholder="Custom item" aria-label="Custom item name" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
            <input className="cms-input w-28" type="number" min={0} placeholder="Price" aria-label="Custom item price" value={custom.price} onChange={(e) => setCustom({ ...custom, price: e.target.value })} />
            <Button skin="cms" variant="secondary" type="submit">Add</Button>
          </form>

          <div className="flex items-center gap-2 font-body text-sm">
            <span className="flex-1">Discount</span>
            <input className="cms-input w-28" type="number" min={0} aria-label="Discount value" value={basket.discount.value || ''}
              onChange={(e) => setBasket((b) => ({ ...b, discount: { ...b.discount, value: Math.max(0, Math.round(Number(e.target.value) || 0)) } }))} />
            <select className="cms-input" aria-label="Discount type" value={basket.discount.type}
              onChange={(e) => setBasket((b) => ({ ...b, discount: { ...b.discount, type: e.target.value as Discount['type'] } }))}>
              <option value="percent">%</option><option value="amount">Rp</option>
            </select>
          </div>

          <dl className="m-0 font-body text-sm space-y-1 border-t border-[var(--lito-border)] pt-2">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatIdr(subtotal)}</dd></div>
            {off > 0 && <div className="flex justify-between"><dt>Discount</dt><dd>- {formatIdr(off)}</dd></div>}
            <div className="flex justify-between font-semibold text-base"><dt>Total</dt><dd>{formatIdr(total)}</dd></div>
          </dl>

          {charging
            ? <ChargePanel total={total} busy={sell.isPending} onCancel={() => setCharging(false)} onCharge={(c) => sell.mutate(c)} />
            : <Button skin="cms" className="w-full" disabled={basket.lines.length === 0} onClick={() => setCharging(true)}>Charge {formatIdr(total)}</Button>}

          <div className="flex flex-wrap gap-3 font-body text-xs">
            <button type="button" className="underline disabled:opacity-40" disabled={!basket.lines.length} onClick={() => { save([...held, basket]); setBasket(EMPTY); setCharging(false) }}>Hold basket</button>
            <button type="button" className="underline disabled:opacity-40" disabled={!basket.lines.length} onClick={() => { setBasket(EMPTY); setCharging(false) }}>Clear</button>
            {held.map((h, i) => (
              <button key={i} type="button" className="underline disabled:opacity-40" disabled={basket.lines.length > 0}
                onClick={() => { setBasket(h); save(held.filter((_, x) => x !== i)) }}>
                Resume {i + 1} ({formatIdr(totals(h).total)})
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  )
}

export default function PosPage() {
  const { activeSite } = useWebsiteStore()
  // Keyed by site so a basket never moves to another website.
  return activeSite ? <Register key={activeSite.id} siteId={activeSite.id} /> : <p className="p-6 font-body text-sm">Choose a website first.</p>
}
