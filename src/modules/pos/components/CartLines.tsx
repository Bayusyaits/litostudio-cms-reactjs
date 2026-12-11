// The ordered items: one block per product, one row per variant, each with its price and note.
import { useState } from 'react'
import { ChevronDown, ChevronUp, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@litostudio/ui-cms'
import type { PosQuote } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { groupLines, usePosCart, type CartLine } from '../posCart'

type Priced = PosQuote['lines'][number] | undefined

function Row({ line, priced, canPrice }: { line: CartLine; priced: Priced; canPrice: boolean }) {
  const { setQuantity, setNote, setPrice, remove } = usePosCart()
  const [editing, setEditing] = useState<string | null>(null)
  const label = line.variantName ?? line.name
  const unit = priced?.unit_price ?? line.customPrice ?? line.price
  const original = priced?.original_price ?? (line.customPrice !== undefined ? line.price : undefined)

  function commit() {
    if (editing === null) return
    const price = Math.round(Number(editing))
    // Empty, or the shelf price again, goes back to the shelf price.
    setPrice(line.key, editing.trim() === '' || !(price >= 0) || price === line.price ? undefined : price)
    setEditing(null)
  }

  return (
    // Focusable, so a tap on a touch screen opens the note field too.
    <li tabIndex={0} className="group rounded-lg p-2 space-y-1.5 outline-none hover:bg-[var(--cms-main-bg)] focus-within:bg-[var(--cms-main-bg)]">
      <div className="flex items-start gap-2">
        <span className="font-semibold">{line.quantity}x</span>
        <div className="flex-1 min-w-0">
          <div>{label}</div>
          {line.booking && <div className="text-xs text-[var(--text-muted)]">{[line.booking.date, line.booking.time, line.booking.technician, line.booking.location].filter(Boolean).join(' · ')}</div>}
          <div className="text-xs text-[var(--text-muted)]">
            {editing === null ? (
              <button type="button" disabled={!canPrice || !line.product_id} aria-label={`Change price of ${label}`}
                className="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[var(--text-muted)] enabled:cursor-pointer enabled:hover:underline"
                onClick={() => setEditing(String(unit))}>
                @ {formatIdr(unit)}
                {original !== undefined && original !== unit && <s>{formatIdr(original)}</s>}
                {canPrice && line.product_id && <Pencil className="w-3 h-3" aria-hidden />}
              </button>
            ) : (
              <input className="cms-input" style={{ width: 130 }} type="number" min={0} autoFocus aria-label={`New price of ${label}`} value={editing}
                onChange={(e) => setEditing(e.target.value)} onBlur={commit}
                onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(null) }} />
            )}
          </div>
        </div>
        <span className="font-semibold">{formatIdr(priced?.total_price ?? unit * line.quantity)}</span>
      </div>
      <div className="flex items-center gap-2">
        {!line.booking && <>
          <Button skin="cms" variant="secondary" size="icon" aria-label={`One less ${line.name}`} onClick={() => (line.quantity > 1 ? setQuantity(line.key, line.quantity - 1) : remove(line.key))}><Minus className="w-3.5 h-3.5" /></Button>
          <input type="number" min={1} className="cms-input text-center" style={{ width: 60 }} aria-label={`Quantity of ${line.name}`} value={line.quantity}
            onChange={(e) => setQuantity(line.key, Number(e.target.value))} />
          <Button skin="cms" variant="secondary" size="icon" aria-label={`One more ${line.name}`} disabled={line.stock !== null && line.quantity >= line.stock} onClick={() => setQuantity(line.key, line.quantity + 1)}><Plus className="w-3.5 h-3.5" /></Button>
        </>}
        <Button skin="cms" variant="ghost" size="icon" className="ml-auto" aria-label={`Remove ${line.name}`} onClick={() => remove(line.key)}><Trash2 className="w-4 h-4" /></Button>
      </div>
      <input className={`cms-input text-xs ${line.note ? '' : 'hidden group-hover:block group-focus-within:block'}`} maxLength={300}
        placeholder="Add a note" aria-label={`Note for ${line.name}`} value={line.note ?? ''} onChange={(e) => setNote(line.key, e.target.value)} />
    </li>
  )
}

export function CartLines({ quote, canPrice }: { quote: PosQuote | undefined; canPrice: boolean }) {
  const lines = usePosCart((s) => s.lines)
  const [closed, setClosed] = useState<Set<string>>(() => new Set())
  if (!lines.length) return <p className="m-0 py-6 text-center text-[var(--text-muted)]">No items yet. Tap a product to add it.</p>

  return (
    <ul className="m-0 p-0 list-none space-y-3" aria-label="Ordered items">
      {groupLines(lines).map((group) => {
        const hidden = closed.has(group.key)
        const total = group.lines.reduce((s, { line, index }) => s + (quote?.lines[index]?.total_price ?? (line.customPrice ?? line.price) * line.quantity), 0)
        return (
          <li key={group.key} className="space-y-2">
            <div className="flex gap-3">
              {group.image
                ? <img src={group.image} alt="" className="w-16 h-16 rounded-lg object-cover shrink-0" />
                : <span className="w-16 h-16 rounded-lg bg-[var(--cms-main-bg)] shrink-0" />}
              <div className="flex-1 min-w-0">
                <div className="font-semibold line-clamp-2">{group.name}</div>
                <div className="flex justify-between gap-2 pt-1 text-xs text-[var(--text-muted)]">
                  <span>Total price</span><span className="text-sm font-semibold text-[var(--lito-teal)]">{formatIdr(total)}</span>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--lito-border)] p-1">
              {!hidden && <ul className="m-0 p-0 list-none">
                {group.lines.map(({ line, index }) => <Row key={line.key} line={line} priced={quote?.lines[index]} canPrice={canPrice} />)}
              </ul>}
              <button type="button" aria-expanded={!hidden}
                className="w-full flex items-center justify-center gap-1 py-1 bg-transparent border-0 cursor-pointer text-xs text-[var(--text-primary)]"
                onClick={() => setClosed((s) => { const next = new Set(s); if (!next.delete(group.key)) next.add(group.key); return next })}>
                {hidden ? <>View details <ChevronDown className="w-3.5 h-3.5" /></> : <>Hide details <ChevronUp className="w-3.5 h-3.5" /></>}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
