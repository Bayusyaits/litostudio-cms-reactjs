// What goes into the order for one package: the quantity of each product, split over its variants.
import { useState } from 'react'
import { Minus, Plus, X } from 'lucide-react'
import { Button, Modal } from '@litostudio/ui-cms'
import type { PosProduct } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { packageBlock, productLine, type CartLine, type Package } from '../posCart'

const keyOf = (productId: string, variantId?: string) => `${productId}:${variantId ?? ''}`

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number | null; onChange: (n: number) => void }) {
  return (
    <span className="flex items-center gap-2">
      <Button skin="cms" type="button" variant="secondary" size="icon" aria-label={`Less ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}><Minus className="w-3.5 h-3.5" /></Button>
      <span className="w-6 text-center" aria-label={`Quantity of ${label}`}>{value}</span>
      <Button skin="cms" type="button" size="icon" aria-label={`More ${label}`} disabled={value >= (max ?? 999)} onClick={() => onChange(value + 1)}><Plus className="w-3.5 h-3.5" /></Button>
    </span>
  )
}

export function PackageModal({ pack, onAdd, onClose }: { pack: Package; onAdd: (lines: CartLine[]) => void; onClose: () => void }) {
  const usable = pack.products.filter((p) => !packageBlock(p))
  // One of each product without variants; variants are the cashier's choice.
  const [amounts, setAmounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(usable.filter((p) => !p.variants.length).map((p) => [keyOf(p.id), 1])))
  const set = (key: string, n: number) => setAmounts((a) => ({ ...a, [key]: n }))
  const chosen = (p: PosProduct) => (p.variants.length ? p.variants.map((v) => v.id) : [undefined])
    .reduce((s, id) => s + (amounts[keyOf(p.id, id)] ?? 0), 0)

  const lines = usable.flatMap((p) => (p.variants.length ? p.variants.map((v) => v.id) : [undefined]).flatMap((variantId) => {
    const quantity = amounts[keyOf(p.id, variantId)] ?? 0
    return quantity > 0 ? productLine(p, variantId, quantity) ?? [] : []
  }))
  const waiting = usable.filter((p) => p.variants.length && !chosen(p))
  const total = lines.reduce((s, l) => s + l.price * l.quantity, 0)

  return (
    <Modal open onClose={onClose} title={pack.name} width={560} closeIcon={<X className="w-4 h-4" aria-label="Close" />}
      footer={<>
        <Button skin="cms" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button skin="cms" disabled={!lines.length || waiting.length > 0} onClick={() => onAdd(lines)}>Add to order · {formatIdr(total)}</Button>
      </>}>
      <div className="space-y-4 font-body text-sm text-[var(--text-primary)]">
        {pack.products.map((p) => {
          const blocked = packageBlock(p)
          return (
            <fieldset key={p.id} className={`border-0 p-0 m-0 ${blocked ? 'opacity-50' : ''}`}>
              <legend className="w-full flex justify-between gap-3 font-semibold">
                <span>{p.name}</span>
                {blocked && <span className="font-normal text-xs">{blocked}</span>}
              </legend>
              {!blocked && !p.variants.length && (
                <div className="flex items-center gap-3 py-1">
                  <span className="flex-1">{formatIdr(Number(p.price ?? 0))}{p.stock !== null && <span className="text-xs text-[var(--text-muted)]"> · {p.stock} left</span>}</span>
                  <Stepper label={p.name} value={amounts[keyOf(p.id)] ?? 0} max={p.stock} onChange={(n) => set(keyOf(p.id), n)} />
                </div>
              )}
              {!blocked && p.variants.map((v) => (
                <div key={v.id} className="flex items-center gap-3 border-b border-[var(--lito-border)] py-1.5">
                  <span className="flex-1">{v.name}{v.stock !== null && <span className="text-xs text-[var(--text-muted)]"> · {v.stock === 0 ? 'sold out' : `${v.stock} left`}</span>}</span>
                  <span>{formatIdr(Number(v.price ?? 0))}</span>
                  <Stepper label={`${p.name} ${v.name}`} value={amounts[keyOf(p.id, v.id)] ?? 0} max={v.stock} onChange={(n) => set(keyOf(p.id, v.id), n)} />
                </div>
              ))}
            </fieldset>
          )
        })}
        {waiting.length > 0 && <p className="m-0 text-xs text-[var(--cms-danger)]">Choose a variant for: {waiting.map((p) => p.name).join(', ')}</p>}
        <p className="m-0 text-xs text-[var(--text-muted)]">Offers and vouchers are applied in the order.</p>
      </div>
    </Modal>
  )
}
