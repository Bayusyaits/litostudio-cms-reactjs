// The till: find or scan → basket → server price → payment → receipt → next sale.
import { useEffect, useRef, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, X, XCircle } from 'lucide-react'
import { Button, Modal, getErrorMessage, posService, useScannerContext, useToast } from '@litostudio/ui-cms'
import type { PosPayment, PosPaymentMethod, PosProduct, PosSale } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { CartPanel } from './components/CartPanel'
import { Catalog } from './components/Catalog'
import { PackageModal } from './components/PackageModal'
import { ItemModal } from './components/ItemModal'
import { PaymentModal } from './components/PaymentModal'
import { Receipt } from './components/Receipt'
import { addLines, cartData, findByCode, needsChoices, packageBlock, productLine, type Package, toCartInput, usePosCart, type CartLine } from './posCart'
import { discardDraft, saveDraft } from './posDraft'
import { usePos } from './usePos'

export default function SellView() {
  const { siteId, siteName, isManager } = usePos()
  const toast = useToast()
  const qc = useQueryClient()
  const cart = usePosCart()
  const { openCamera, registerHandler } = useScannerContext()
  const searchRef = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState<{ product: PosProduct; variantId?: string } | null>(null)
  const [paying, setPaying] = useState(false)
  const [receipt, setReceipt] = useState<PosSale | null>(null)
  const [cartOpen, setCartOpen] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const [pack, setPack] = useState<Package | null>(null)
  const [method, setMethod] = useState<PosPaymentMethod>('cash')

  const catalog = useQuery({ queryKey: ['pos', 'catalog', siteId], queryFn: () => posService.catalog(siteId), refetchInterval: 30_000 })
  const summary = useQuery({ queryKey: ['pos', 'summary', siteId], queryFn: () => posService.summary(siteId), refetchInterval: 30_000 })
  const settings = useQuery({ queryKey: ['pos', 'settings', siteId], queryFn: () => posService.settings(siteId) })

  const checkout = useQuery({ queryKey: ['pos', 'checkout-options', siteId], queryFn: () => posService.checkoutOptions(siteId) })

  const orderTypes = catalog.data?.business.order_types ?? ['walk_in' as const]
  const orderType = cart.fulfillment && orderTypes.includes(cart.fulfillment) ? cart.fulfillment : orderTypes[0]!

  // Priced by the server shortly after the basket stops changing.
  const body = cart.lines.length ? JSON.stringify(toCartInput(siteId, { ...cartData(cart), fulfillment: catalog.data ? orderType : undefined })) : ''
  const [priced, setPriced] = useState(body)
  useEffect(() => {
    const timer = setTimeout(() => setPriced(body), 300)
    return () => clearTimeout(timer)
  }, [body])
  const quote = useQuery({
    queryKey: ['pos', 'quote', priced],
    queryFn: () => posService.quote(JSON.parse(priced)),
    enabled: !!priced,
    placeholderData: keepPreviousData,
    staleTime: 0,
    retry: false,
  })
  const pricing = body !== priced || quote.isFetching

  function addAll(lines: CartLine[]) {
    for (const l of lines) {
      const error = usePosCart.getState().add(l)
      if (error) toast.show({ message: error, variant: 'error' })
    }
  }

  function addPackage(lines: CartLine[]) {
    const result = addLines(usePosCart.getState().lines, lines)
    if ('error' in result) return toast.show({ message: result.error, variant: 'error' })
    usePosCart.getState().update({ lines: result.lines })
    setPack(null)
  }

  /** Straight into the order, unless a variant has to be chosen. */
  function pickPackage(chosen: Package) {
    const usable = chosen.products.filter((p) => !packageBlock(p))
    if (usable.length < chosen.products.length || usable.some((p) => p.variants.length)) return setPack(chosen)
    addPackage(usable.flatMap((p) => productLine(p) ?? []))
  }

  function pick(product: PosProduct, variantId?: string) {
    if (needsChoices(product) && !(variantId && !product.booking)) return setPicking({ product, variantId })
    const line = productLine(product, variantId)
    if (!line) return toast.show({ message: `${product.name} has no price`, variant: 'error' })
    addAll([line])
  }

  // Camera and hardware scans while the search box is not focused (it handles its own Enter).
  const busyWithDialog = !!picking || !!pack || paying || !!receipt || !!failed
  useEffect(() => registerHandler((scan) => {
    if (busyWithDialog || !catalog.data) return
    if (scan.source === 'external_scanner' && document.activeElement === searchRef.current) return
    const found = findByCode(catalog.data.products, scan.value)
    if (found) pick(found.product, found.variantId)
    else toast.show({ message: `No item with code ${scan.value}`, variant: 'error' })
  }))

  const sell = useMutation({
    mutationFn: async (payments: PosPayment[]) => {
      // A draft must be up to date before the sale claims it. An order never saved as one can be sold without.
      await saveDraft(siteId).catch((e: unknown) => { if (usePosCart.getState().bill) throw e })
      const state = usePosCart.getState()
      const input = toCartInput(siteId, { ...cartData(state), fulfillment: orderType })
      const nik = state.customer.nik?.trim()
      return posService.sell({
        ...input,
        customer: nik ? { ...input.customer, nik } : input.customer,
        store_id: state.storeId,
        client_sale_id: state.saleId,
        payments,
        hold: state.bill ? { id: state.bill.id, updated_at: state.bill.updated_at } : undefined,
      })
    },
    onSuccess: (sale) => {
      setReceipt(sale)
      setPaying(false)
      setCartOpen(false)
      cart.clear()
      void qc.invalidateQueries({ queryKey: ['pos'] })
    },
    onError: (e) => {
      setPaying(false)
      setFailed(getErrorMessage(e))
      // Stock, bookings or promos may have changed: show the current picture.
      void qc.invalidateQueries({ queryKey: ['pos'] })
    },
  })

  /** Keeps the order as a draft (History → Drafts), or discards it, then starts afresh. */
  async function finishOrder(keep: boolean) {
    try {
      if (keep) {
        await saveDraft(siteId)
        cart.clear()
        toast.show({ message: 'Order kept in History → Drafts', variant: 'success' })
      } else await discardDraft(siteId)
      setCartOpen(false)
    } catch (e) {
      toast.show({ message: keep ? 'Draft not saved' : 'Draft not removed', description: getErrorMessage(e), variant: 'error' })
    }
    void qc.invalidateQueries({ queryKey: ['pos', 'holds', siteId] })
  }

  const count = cart.lines.reduce((s, l) => s + l.quantity, 0)

  return (
    <div className="flex-1 min-h-0 flex relative">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {summary.data && (
          <p className="m-0 px-4 pt-3 font-body text-xs text-[var(--text-muted)]">
            Today: <strong className="text-[var(--text-primary)]">{summary.data.sales} sales · {formatIdr(summary.data.total)}</strong>
            {Object.entries(summary.data.by_method).map(([m, v]) => <span key={m}> · {m} {formatIdr(v ?? 0)}</span>)}
          </p>
        )}
        {catalog.isLoading && <p className="p-4 font-body text-sm text-[var(--text-muted)]">Loading products…</p>}
        {catalog.isError && (
          <div className="p-4 space-y-2 font-body text-sm">
            <p className="m-0 text-[var(--cms-danger)]">{getErrorMessage(catalog.error)}</p>
            <Button skin="cms" variant="secondary" onClick={() => void catalog.refetch()}>Try again</Button>
          </div>
        )}
        {catalog.data && <Catalog ref={searchRef} catalog={catalog.data} onPick={(p, v) => { if (!busyWithDialog) pick(p, v) }} onScanCamera={openCamera}
          onPickPackage={(p) => { if (!busyWithDialog) pickPackage(p) }} />}
        <div className="xl:hidden shrink-0 p-3 border-t border-[var(--lito-border)] bg-[var(--cms-card-bg)]">
          <Button skin="cms" className="w-full" onClick={() => setCartOpen(true)}>
            Basket · {count} item{count === 1 ? '' : 's'}{count > 0 && quote.data && !pricing ? ` · ${formatIdr(quote.data.totals.total)}` : ''}
          </Button>
        </div>
      </div>

      {/* A column on wide screens, a panel over the catalogue below. */}
      {cartOpen && <button type="button" aria-label="Close basket" className="xl:hidden absolute inset-0 bg-black/40 border-0 z-20" onClick={() => setCartOpen(false)} />}
      <div className={`${cartOpen ? 'absolute inset-y-0 right-0 z-30 w-full max-w-[400px]' : 'hidden'} xl:static xl:block xl:w-[400px] xl:shrink-0 xl:min-h-0`}>
        <CartPanel siteId={siteId} isManager={isManager} quote={quote.data} pricing={pricing} quoteError={quote.error}
          busy={sell.isPending} orderTypes={orderTypes} loyalty={!!catalog.data?.loyalty} method={method} onMethod={setMethod} onCharge={() => setPaying(true)}
          onNewOrder={() => void finishOrder(true)} onDiscard={() => void finishOrder(false)} onClose={() => setCartOpen(false)} />
      </div>

      {picking && catalog.data && (
        <ItemModal key={picking.product.id} siteId={siteId} product={picking.product} variantId={picking.variantId} products={catalog.data.products}
          inCart={new Set(cart.lines.flatMap((l) => l.product_id ?? []))}
          onAdd={(lines) => { addAll(lines); setPicking(null) }} onClose={() => setPicking(null)} />
      )}
      {pack && <PackageModal key={pack.id} pack={pack} onAdd={addPackage} onClose={() => setPack(null)} />}
      {paying && quote.data && <PaymentModal initialMethod={method} accounts={checkout.data?.accounts} total={quote.data.totals.total} busy={sell.isPending} onConfirm={(p) => sell.mutate(p)} onClose={() => setPaying(false)}
        onFailed={() => { setPaying(false); setFailed('The payment did not go through. Nothing was recorded.') }} />}
      {failed && (
        <Modal open onClose={() => setFailed(null)} title="Payment not completed" closeIcon={<X className="w-4 h-4" aria-label="Close" />}
          footer={<>
            <Button skin="cms" variant="secondary" onClick={() => setFailed(null)}>Back to order</Button>
            <Button skin="cms" disabled={!quote.data || !cart.lines.length} onClick={() => { setFailed(null); setPaying(true) }}>Try again</Button>
          </>}>
          <div role="alert" className="flex flex-col items-center gap-2 text-center font-body text-sm text-[var(--text-primary)]">
            <XCircle className="w-14 h-14 text-[var(--cms-danger)]" aria-hidden />
            <p className="m-0">{failed}</p>
            <p className="m-0 text-xs text-[var(--text-muted)]">The order is still here. If money left the customer’s account, check History before charging again.</p>
          </div>
        </Modal>
      )}
      {receipt && (
        <Modal open onClose={() => setReceipt(null)} title="Payment successful" closeIcon={<X className="w-4 h-4" aria-label="Close" />}
          footer={<>
            <Button skin="cms" variant="secondary" onClick={() => window.print()}>Print receipt</Button>
            <Button skin="cms" onClick={() => setReceipt(null)}>New sale</Button>
          </>}>
          <div className="flex flex-col items-center gap-2 pb-3 font-body text-sm text-[var(--text-primary)]">
            <CheckCircle2 className="w-14 h-14 text-[var(--lito-teal)]" aria-hidden />
            <p className="m-0 font-semibold">{formatIdr(receipt.total_amount)} paid</p>
          </div>
          <Receipt sale={receipt} siteName={siteName} settings={settings.data} />
        </Modal>
      )}
    </div>
  )
}
