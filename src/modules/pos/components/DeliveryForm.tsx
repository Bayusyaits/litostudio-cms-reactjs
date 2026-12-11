// Courier delivery from the till: address, then one of the shop's couriers at its real price.
// Without a courier chosen the shop delivers it itself and nothing is charged.
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button, getErrorMessage, posService } from '@litostudio/ui-cms'
import type { PosDelivery, PosRate } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { toCartInput, cartData, usePosCart } from '../posCart'

const EMPTY = { recipient_name: '', recipient_phone: '', address_line: '', postal_code: '' }

export function DeliveryForm({ siteId }: { siteId: string }) {
  const cart = usePosCart()
  const options = useQuery({ queryKey: ['pos', 'checkout-options', siteId], queryFn: () => posService.checkoutOptions(siteId) })
  const [form, setForm] = useState(() => cart.delivery ?? { ...EMPTY, recipient_name: cart.customer.name, recipient_phone: cart.customer.phone })
  const rates = useMutation({
    mutationFn: () => posService.rates(siteId, toCartInput(siteId, cartData(cart)).items, form.postal_code),
  })

  const areas = useQuery({
    queryKey: ['postal', form.postal_code], queryFn: () => posService.postalAreas(form.postal_code),
    enabled: /^[0-9]{5}$/.test(form.postal_code), staleTime: Infinity,
  }).data

  if (!options.data?.courier_enabled) return null

  const complete = form.recipient_name.trim().length > 0 && form.recipient_phone.trim().length >= 5
    && form.address_line.trim().length >= 5 && /^[0-9]{5}$/.test(form.postal_code)
  const key = (r: PosRate) => `${r.courierCode}::${r.courierServiceCode}`
  const chosen = cart.delivery ? `${cart.delivery.courier_company}::${cart.delivery.courier_type}` : ''

  // A changed address needs a new price, so the chosen courier is dropped.
  function change(patch: Partial<typeof form>) {
    setForm({ ...form, ...patch })
    rates.reset()
    if (cart.delivery) cart.update({ delivery: undefined })
  }

  function choose(value: string) {
    const rate = rates.data?.find((r) => key(r) === value)
    const delivery: PosDelivery | undefined = rate && { ...form, courier_company: rate.courierCode, courier_type: rate.courierServiceCode }
    cart.update({ delivery, fulfillment: 'delivery' })
  }

  const field = (name: keyof typeof EMPTY, label: string) => (
    <input className="cms-input" aria-label={label} placeholder={label} value={form[name]} onChange={(e) => change({ [name]: e.target.value })} />
  )

  return (
    <fieldset className="m-0 border-0 p-0 space-y-2">
      <legend className="text-xs text-[var(--text-muted)] mb-1">Courier delivery</legend>
      {field('recipient_name', 'Recipient name')}
      {field('recipient_phone', 'Recipient phone')}
      {field('address_line', 'Address')}
      {field('postal_code', 'Postal code (5 digits)')}
      {areas && (
        <p className="m-0 text-xs text-[var(--text-muted)]">
          {areas.length ? `${[...new Set(areas.map((a) => a.district_name))].join(', ')}: ${areas.slice(0, 4).map((a) => a.village_name).join(', ')}${areas.length > 4 ? '…' : ''}` : 'Postal code not found. Check it with the customer.'}
        </p>
      )}
      <Button skin="cms" variant="secondary" size="sm" type="button" loading={rates.isPending} disabled={!complete || !cart.lines.length} onClick={() => rates.mutate()}>Get courier prices</Button>
      {rates.isError && <p role="alert" className="m-0 text-xs text-[var(--cms-danger)]">{getErrorMessage(rates.error)}</p>}
      {rates.data && (
        <select className="cms-input" aria-label="Courier" value={chosen} onChange={(e) => choose(e.target.value)}>
          <option value="">Own delivery (no courier fee)</option>
          {rates.data.map((r) => <option key={key(r)} value={key(r)}>{r.courierName} {r.courierServiceName} · {formatIdr(r.price)} · {r.duration}</option>)}
        </select>
      )}
      {!rates.data && cart.delivery && <p className="m-0 text-xs">Courier: {cart.delivery.courier_company.toUpperCase()} {cart.delivery.courier_type}</p>}
    </fieldset>
  )
}
