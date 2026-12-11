// Vouchers and offers of this store: type a code or pick one to apply it.
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Tag, X } from 'lucide-react'
import { posService } from '@litostudio/ui-cms'
import type { PosPromotion } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { usePosCart } from '../posCart'

const worth = (p: PosPromotion) => (p.discount_type === 'percentage' ? `${p.discount_value}% off` : `${formatIdr(p.discount_value)} off`)

export function PromoPicker({ siteId, errors }: { siteId: string; errors: { code: string; message: string }[] }) {
  const { promoCodes, update } = usePosCart()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const list = useQuery({ queryKey: ['pos', 'promotions', siteId], queryFn: () => posService.promotions(siteId) })
  const term = text.trim().toUpperCase()
  const matches = (list.data ?? []).filter((p) => !term || p.code?.includes(term) || p.name.toUpperCase().includes(term))
  const full = promoCodes.length >= 2

  function apply(code: string) {
    if (!promoCodes.includes(code) && !full) update({ promoCodes: [...promoCodes, code] })
    setText('')
    setOpen(false)
  }

  return (
    <div className="space-y-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <form className="relative" onSubmit={(e) => { e.preventDefault(); if (term) apply(term) }}>
        <input className="cms-input" placeholder={full ? 'Two codes applied' : 'Voucher or promo code'} aria-label="Promo code" autoComplete="off"
          role="combobox" aria-expanded={open} disabled={full} value={text} onFocus={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setOpen(true) }} />
        {open && !full && (
          <ul role="listbox" aria-label="Promotions" onMouseDown={(e) => e.preventDefault()} className="absolute bottom-full left-0 right-0 z-20 mb-1 max-h-60 overflow-y-auto m-0 p-1 list-none cms-card shadow-lg">
            {matches.map((p) => (
              <li key={p.code ?? p.name} role="option" aria-selected={false}>
                <button type="button" disabled={!p.code} onClick={() => p.code && apply(p.code)}
                  className="w-full flex items-center gap-2 text-left rounded px-2 py-1.5 bg-transparent border-0 text-[var(--text-primary)] enabled:cursor-pointer enabled:hover:bg-[var(--cms-main-bg)]">
                  <Tag className="w-4 h-4 text-[var(--lito-teal)] shrink-0" aria-hidden />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold truncate">{p.code ?? p.name}</span>
                    <span className="block text-xs text-[var(--text-muted)] truncate">
                      {p.code ? `${p.name} · ` : 'Applies by itself · '}{worth(p)}{p.min_order_amount > 0 && ` · min ${formatIdr(p.min_order_amount)}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {matches.length === 0 && (
              <li className="px-2 py-1.5 text-xs text-[var(--text-muted)]">{term ? 'No promotion matches. Press Enter to try this code.' : 'No active promotions.'}</li>
            )}
          </ul>
        )}
      </form>
      {promoCodes.map((code) => {
        const failed = errors.find((x) => x.code.toUpperCase() === code)
        return (
          <div key={code} className="flex items-center gap-2 rounded-lg bg-[var(--lito-teal)]/10 px-3 py-2 text-xs">
            <Tag className="w-3.5 h-3.5" aria-hidden />
            <span className="flex-1"><strong>{code}</strong>{failed ? <span className="text-[var(--cms-danger)]"> — {failed.message}</span> : ' applied'}</span>
            <button type="button" aria-label={`Remove ${code}`} className="bg-transparent border-0 p-0 cursor-pointer text-[var(--text-muted)]"
              onClick={() => update({ promoCodes: promoCodes.filter((x) => x !== code) })}><X className="w-4 h-4" /></button>
          </div>
        )
      })}
    </div>
  )
}
