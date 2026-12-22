// Editable table cell: type in it and it saves by itself, 2 seconds after the last key or the moment the cell loses focus.
// Enter saves now, Escape puts the old value back. A failed save puts the old value back too (the caller shows the reason).
import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Check, Loader2 } from 'lucide-react'
import { formatMoney } from '@/lib/utils'

export const INLINE_SAVE_DELAY_MS = 2000

const SEPARATORS = new Map<string, { group: string; decimal: string }>()
const separators = (cur: string) => {
  let v = SEPARATORS.get(cur)
  if (!v) {
    const parts = new Intl.NumberFormat(cur === 'IDR' ? 'id-ID' : 'en-US').formatToParts(1000.5)
    v = { group: parts.find((p) => p.type === 'group')?.value ?? ',', decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.' }
    SEPARATORS.set(cur, v)
  }
  return v
}
const toText = (v: string | number | null) => (v === null || v === undefined ? '' : String(v))
/** "150000.5" -> "150.000,5" (id) while editing. */
export function priceEditText(raw: string, cur: string): string {
  const { group, decimal } = separators(cur)
  const [int = '', frac] = raw.split('.')
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, group)
  return frac !== undefined && cur !== 'IDR' ? `${grouped}${decimal}${frac}` : grouped
}
/** What the person typed -> "150000.5". IDR has no decimals, others keep up to 2. */
export function priceRaw(typed: string, cur: string): string {
  const { group, decimal } = separators(cur)
  const noGroup = typed.split(group).join('')
  const [int = '', ...rest] = noGroup.split(decimal)
  const digits = int.replace(/\D/g, '')
  const frac = rest.join('').replace(/\D/g, '').slice(0, 2)
  return cur !== 'IDR' && rest.length ? `${digits}.${frac}` : digits
}

type State = 'idle' | 'saving' | 'saved' | 'error'

interface Props {
  value: string | number | null
  type?: 'text' | 'number'
  /** Resolve on success, reject on failure. Receives the cleaned value (null when a number cell is emptied). */
  onSave: (next: string | number | null) => Promise<unknown>
  label: string
  placeholder?: string
  min?: number
  integer?: boolean
  /** Text cells that must not be emptied (a name). */
  required?: boolean
  maxLength?: number
  align?: 'left' | 'right'
  /** Makes this a price cell: currency when idle (Rp 150.000), grouped number while editing (150.000). */
  currency?: string | null
  className?: string
}

export function InlineCell({ value, type = 'text', onSave, label, placeholder, min, integer, required, maxLength, align = 'left', currency, className = '' }: Props) {
  const saved = useRef(toText(value))
  const [draft, setDraft] = useState(toText(value))
  const [state, setState] = useState<State>('idle')
  const [focused, setFocused] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const fade = useRef<ReturnType<typeof setTimeout>>()
  const live = useRef({ draft, onSave })
  live.current = { draft, onSave }

  // The list can refresh underneath: follow it unless the person is mid-edit.
  useEffect(() => {
    const next = toText(value)
    if (next !== saved.current && draft === saved.current) setDraft(next)
    saved.current = next
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const clean = (text: string): string | number | null | undefined => {
    const t = text.trim()
    if (type === 'text') return required && !t ? undefined : t
    if (t === '') return required ? undefined : null
    const n = Number(t)
    if (!Number.isFinite(n) || (integer && !Number.isInteger(n)) || (min !== undefined && n < min)) return undefined
    return n
  }

  const commit = async (text: string) => {
    clearTimeout(timer.current)
    const next = clean(text)
    if (next === undefined) { setDraft(saved.current); setState('idle'); return }   // invalid: back to the old value
    if (toText(next) === saved.current) { setDraft(saved.current); return }          // nothing changed
    setState('saving')
    try {
      await live.current.onSave(next)
      saved.current = toText(next)
      setDraft(saved.current)
      setState('saved')
      clearTimeout(fade.current)
      fade.current = setTimeout(() => setState('idle'), 1500)
    } catch {
      setDraft(saved.current)
      setState('error')
    }
  }

  // Leaving the page with an unsaved edit still saves it.
  useEffect(() => () => {
    clearTimeout(timer.current); clearTimeout(fade.current)
    const next = clean(live.current.draft)
    if (next !== undefined && toText(next) !== saved.current) void live.current.onSave(next).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const change = (typed: string) => {
    const text = cur ? priceRaw(typed, cur) : typed
    setDraft(text); setState('idle')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void commit(text), INLINE_SAVE_DELAY_MS)
  }

  const cur = currency === undefined ? undefined : currency || 'IDR'
  const shown = !cur ? draft : focused ? priceEditText(draft, cur) : draft === '' || !Number.isFinite(Number(draft)) ? draft : formatMoney(Number(draft), cur)

  return (
    <div className={`relative flex items-center ${type === 'number' ? 'min-w-[130px]' : ''} ${className}`}>
      <input
        value={shown}
        type={type === 'number' && !cur ? 'number' : 'text'}
        inputMode={type === 'number' ? 'decimal' : undefined}
        min={min}
        step={integer ? 1 : 'any'}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={state === 'error'}
        onChange={(e) => change(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); void commit(draft) }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') { clearTimeout(timer.current); setDraft(saved.current); setState('idle') }
        }}
        className={`w-full h-8 pl-2 pr-7 rounded border bg-transparent font-body text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors
          ${state === 'error' ? 'border-[var(--s-danger)]' : 'border-transparent hover:border-[var(--lito-border)] focus:border-[var(--lito-gold-deep)] focus:bg-[var(--lito-cream-alt)]'}
          ${align === 'right' ? 'text-right' : ''}`}
      />
      <span className="absolute right-2 pointer-events-none" aria-live="polite">
        {state === 'saving' && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-muted)]" aria-label="Saving" />}
        {state === 'saved' && <Check className="w-3.5 h-3.5 text-[var(--s-success,var(--lito-teal))]" aria-label="Saved" />}
        {state === 'error' && <AlertCircle className="w-3.5 h-3.5 text-[var(--s-danger)]" aria-label="Not saved" />}
      </span>
    </div>
  )
}
