// Name, phone and email of the buyer. Typing in any of them suggests people seen before, online or at the till.
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { posService } from '@litostudio/ui-cms'
import { customerOf, usePosCart } from '../posCart'

const FIELDS = [
  { key: 'name', label: 'Customer name', placeholder: 'Name', type: 'text' },
  { key: 'phone', label: 'Customer phone', placeholder: 'Phone number', type: 'tel' },
  { key: 'email', label: 'Customer email', placeholder: 'Email', type: 'email' },
] as const

export function CustomerPicker({ siteId, loyalty }: { siteId: string; loyalty: boolean }) {
  const { customer, update } = usePosCart()
  const [active, setActive] = useState<(typeof FIELDS)[number]['key'] | null>(null)
  const term = active ? customer[active].trim() : ''
  const found = useQuery({
    queryKey: ['pos', 'customers', siteId, term],
    queryFn: () => posService.customers(siteId, term),
    // An empty box lists the most recent buyers.
    enabled: !!active,
  })
  const options = found.data ?? []
  const note = found.isError ? 'Could not load customers.'
    : found.isLoading ? 'Searching…'
      : options.length === 0 ? (term ? 'No customer found. New customers are saved after payment.' : 'No buyers yet. Type the details; they are saved after payment.')
        : null

  return (
    <div className="space-y-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setActive(null) }}>
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>Customer{loyalty && customer.points !== null && ` · Member · ${customer.points} points`}</span>
        {(customer.name || customer.phone || customer.email || customer.nik) && (
          <button type="button" className="underline bg-transparent border-0 cursor-pointer text-[var(--text-muted)]"
            onClick={() => update({ customer: { name: '', email: '', phone: '', points: null, nik: '' } })}>Reset</button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {FIELDS.map(({ key, label, placeholder, type }) => (
          <div key={key} className={`relative ${key === 'email' ? 'col-span-2' : ''}`}>
            <input className="cms-input" type={type} placeholder={placeholder} aria-label={label} autoComplete="off" value={customer[key]}
              role="combobox" aria-expanded={active === key}
              onFocus={() => setActive(key)} onClick={() => setActive(key)}
              onKeyDown={(e) => { if (e.key === 'Escape') setActive(null) }}
              onChange={(e) => { setActive(key); update({ customer: { ...customer, [key]: e.target.value, points: null } }) }} />
            {active === key && (
              <ul role="listbox" aria-label="Customers" onMouseDown={(e) => e.preventDefault()}
                className={`absolute top-full z-20 mt-1 max-h-60 overflow-y-auto m-0 p-1 list-none cms-card shadow-lg ${key === 'email' ? 'left-0 w-full' : `w-[calc(200%+0.5rem)] ${key === 'phone' ? 'right-0' : 'left-0'}`}`}>
                {note && <li className="px-2 py-1.5 text-xs text-[var(--text-muted)]">{note}</li>}
                {options.map((c) => (
                  <li key={`${c.email}${c.phone}${c.name}`} role="option" aria-selected={false}>
                    <button type="button" className="w-full flex items-center gap-2 text-left rounded px-2 py-1.5 cursor-pointer bg-transparent border-0 text-[var(--text-primary)] hover:bg-[var(--cms-main-bg)]"
                      onClick={() => { update({ customer: customerOf(c) }); setActive(null) }}>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold truncate">{c.name ?? c.email ?? c.phone}</span>
                        <span className="block text-xs text-[var(--text-muted)] truncate">{[c.phone, c.email].filter(Boolean).join(' · ')}</span>
                      </span>
                      {loyalty && c.points !== null && (
                        <span className="shrink-0 rounded-full bg-[var(--lito-teal)]/15 px-2 py-0.5 text-[11px] font-semibold">Member · {c.points} pts</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <div className="space-y-1">
        <input className="cms-input" inputMode="numeric" maxLength={16} placeholder="NIK (16 digits, optional)" aria-label="Customer NIK" autoComplete="off"
          value={customer.nik ?? ''} aria-invalid={!!customer.nik && customer.nik.length !== 16}
          onChange={(e) => update({ customer: { ...customer, nik: e.target.value.replace(/\D/g, '') } })} />
        <p className={`m-0 text-xs ${customer.nik && customer.nik.length !== 16 ? 'text-[var(--s-danger)]' : 'text-[var(--text-muted)]'}`}>
          {customer.nik && customer.nik.length !== 16 ? 'NIK must be 16 digits.' : 'Printed on the receipt. Not saved in the customer list or open bills.'}
        </p>
      </div>
      {loyalty && !customer.email.trim() && !!(customer.name || customer.phone) && <p className="m-0 text-xs text-[var(--text-muted)]">Add an email to earn loyalty points.</p>}
    </div>
  )
}
