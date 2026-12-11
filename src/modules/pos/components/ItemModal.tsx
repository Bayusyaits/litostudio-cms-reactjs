// Choices for one item before it goes in the basket: variant, quantity, note, booking and linked items.
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Minus, Plus, X } from 'lucide-react'
import { Button, Modal, posService } from '@litostudio/ui-cms'
import type { PosProduct } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { isSoldOut, needsChoices, productLine, type CartLine } from '../posCart'

interface Props {
  siteId: string
  product: PosProduct
  variantId?: string
  products: PosProduct[]
  /** Linked items already in the basket are not offered again. */
  inCart: Set<string>
  onAdd: (lines: CartLine[]) => void
  onClose: () => void
}

export function ItemModal({ siteId, product, variantId: initial, products, inCart, onAdd, onClose }: Props) {
  const rules = product.booking
  const [variantId, setVariantId] = useState(initial ?? product.variants.find((v) => v.stock !== 0)?.id)
  const [quantity, setQuantity] = useState(1)
  const [note, setNote] = useState('')
  const [booking, setBooking] = useState({ date: rules?.min ?? '', time: '', location: '', technician: '' })
  const linked = product.related.flatMap((r) => {
    const other = products.find((p) => p.id === r.id)
    return other && !inCart.has(r.id) ? [{ ...r, product: other }] : []
  })
  // A required add-on starts ticked. One that needs its own choices is added from the list instead.
  const [extras, setExtras] = useState(() => new Set(linked.filter((l) => l.required && !needsChoices(l.product) && !isSoldOut(l.product)).map((l) => l.id)))

  const slot = rules?.booking_type === 'slot'
  const availability = useQuery({
    queryKey: ['pos', 'availability', siteId, product.id, booking.date],
    queryFn: () => posService.availability(siteId, product.id, booking.date),
    enabled: !!rules && !!booking.date,
    staleTime: 0,
  })

  const bookingReady = !rules || (
    !!booking.date && availability.data?.available === true
    && (!slot || !!booking.time)
    && (rules.location_mode !== 'customer' || !!booking.location.trim())
  )
  const line = productLine(product, variantId, rules ? 1 : quantity, {
    note: note.trim() || undefined,
    booking: rules ? {
      date: booking.date,
      time: slot ? booking.time : undefined,
      location: rules.location_mode === 'customer' ? booking.location.trim() : undefined,
      technician: booking.technician || undefined,
    } : undefined,
  })
  const ready = !!line && bookingReady && (!product.variants.length || !!variantId)
  const field = 'block font-body text-xs text-[var(--text-muted)] space-y-1'

  return (
    <Modal open onClose={onClose} title={product.name} width={520} closeIcon={<X className="w-4 h-4" aria-label="Close" />}
      footer={<>
        <Button skin="cms" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button skin="cms" disabled={!ready} onClick={() => {
          const added = linked.filter((l) => extras.has(l.id)).flatMap((l) => productLine(l.product) ?? [])
          onAdd([line!, ...added])
        }}>Add to basket{line ? ` · ${formatIdr(line.price * line.quantity)}` : ''}</Button>
      </>}>
      <div className="space-y-4">
        {product.variants.length > 0 && (
          <fieldset className="border-0 p-0 m-0">
            <legend className="font-body text-sm font-semibold text-[var(--lito-teal)] mb-1">Variant</legend>
            {product.variants.map((v) => (
              <label key={v.id} className={`flex items-center gap-3 border-b border-[var(--lito-border)] py-2 font-body text-sm text-[var(--text-primary)] ${v.stock === 0 ? 'opacity-50' : 'cursor-pointer'}`}>
                <span className="flex-1">{v.name}{v.stock !== null && <span className="text-xs text-[var(--text-muted)]"> · {v.stock === 0 ? 'sold out' : `${v.stock} left`}</span>}</span>
                <span>{formatIdr(Number(v.price ?? 0))}</span>
                <input type="radio" name="pos-variant" checked={v.id === variantId} disabled={v.stock === 0} onChange={() => setVariantId(v.id)} />
              </label>
            ))}
          </fieldset>
        )}

        {rules && (
          <div className="grid grid-cols-2 gap-3">
            <label className={field}>
              <span>{rules.booking_type === 'deadline' ? 'Due date' : rules.booking_type === 'preorder' ? 'Start date' : 'Date'}</span>
              <input type="date" className="cms-input" min={rules.min} max={rules.max} value={booking.date}
                onChange={(e) => setBooking({ ...booking, date: e.target.value, time: '' })} />
            </label>
            {slot && (
              <label className={field}>
                <span>Time</span>
                <select className="cms-input" value={booking.time} onChange={(e) => setBooking({ ...booking, time: e.target.value })}>
                  <option value="">{availability.isFetching ? 'Checking…' : 'Choose a time'}</option>
                  {availability.data?.slots.map((s) => <option key={s.time} value={s.time} disabled={!s.available}>{s.time}{!s.available && ' (booked)'}</option>)}
                </select>
              </label>
            )}
            {rules.technicians.length > 0 && (
              <label className={field}>
                <span>Technician</span>
                <select className="cms-input" value={booking.technician} onChange={(e) => setBooking({ ...booking, technician: e.target.value })}>
                  <option value="">Anyone</option>
                  {rules.technicians.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
            )}
            {rules.location_mode === 'customer' && (
              <label className={`${field} col-span-2`}>
                <span>Customer address</span>
                <input className="cms-input" maxLength={500} value={booking.location} onChange={(e) => setBooking({ ...booking, location: e.target.value })} />
              </label>
            )}
            {rules.location_mode === 'studio' && rules.studio_address && (
              <p className="col-span-2 m-0 font-body text-xs text-[var(--text-muted)]">At the studio: {rules.studio_address}</p>
            )}
            {availability.data?.available === false && <p className="col-span-2 m-0 font-body text-xs text-[var(--cms-danger)]">{availability.data.reason}</p>}
            {availability.isError && <p className="col-span-2 m-0 font-body text-xs text-[var(--cms-danger)]">Could not check that date.</p>}
          </div>
        )}

        {!rules && (
          <div className="flex items-center gap-3 font-body text-sm text-[var(--text-primary)]">
            <span className="flex-1 font-semibold text-[var(--lito-teal)]">Quantity</span>
            <Button skin="cms" variant="secondary" size="icon" aria-label="Less" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus className="w-4 h-4" /></Button>
            <input type="number" min={1} max={999} className="cms-input text-center" style={{ width: 72 }} aria-label="Quantity" value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(999, Math.round(Number(e.target.value)) || 1)))} />
            <Button skin="cms" size="icon" aria-label="More" disabled={quantity >= 999} onClick={() => setQuantity(quantity + 1)}><Plus className="w-4 h-4" /></Button>
          </div>
        )}
        <label className={field}>
          <span>Note</span>
          <textarea className="cms-input" rows={2} maxLength={300} placeholder="Without vegetables" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>

        {linked.length > 0 && (
          <fieldset className="border-0 p-0 m-0 space-y-2">
            <legend className="font-body text-xs text-[var(--text-muted)] mb-1">Goes with it</legend>
            {linked.map((l) => (
              <label key={l.id} className="flex items-center gap-2 font-body text-sm text-[var(--text-primary)]">
                <input type="checkbox" checked={extras.has(l.id)} disabled={needsChoices(l.product) || isSoldOut(l.product)}
                  onChange={() => setExtras((s) => { const next = new Set(s); if (!next.delete(l.id)) next.add(l.id); return next })} />
                <span className="flex-1">
                  {l.product.name}
                  <span className="text-xs text-[var(--text-muted)]">
                    {l.required ? ' · needed' : ' · suggested'}
                    {l.discount_percent > 0 && ` · ${l.discount_percent}% off together`}
                    {needsChoices(l.product) && ' · add it from the list'}
                    {isSoldOut(l.product) && ' · sold out'}
                  </span>
                </span>
                <span>{formatIdr(Number(l.product.price ?? 0))}</span>
              </label>
            ))}
          </fieldset>
        )}
      </div>
    </Modal>
  )
}
