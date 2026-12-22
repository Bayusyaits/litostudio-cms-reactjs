// Booking schedule of a service, and the products that go with it (or the services that go with a product).
// Saved on its own button; the rules live in the backend (apps/backend/src/modules/offerings).
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { Button, Select, Spinner, http, useToast, getErrorMessage } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

type BookingType = 'none' | 'slot' | 'deadline' | 'preorder'

interface Settings {
  booking_type: BookingType
  duration_minutes: number | null
  weekdays: number[]
  open_time: string
  close_time: string
  capacity: number | null
  lead_days: number
  max_advance_days: number
  location_mode: 'none' | 'customer' | 'studio'
  studio_address: string | null
  technicians: string[]
}

interface Relation { id: string; required: boolean; discount_percent: number }

export interface Offering {
  is_service: boolean
  booking_enabled: boolean
  settings: Settings | null
  relations: Relation[]
  candidates: { id: string; name: string }[]
}

const DEFAULTS: Settings = {
  booking_type: 'none', duration_minutes: 60, weekdays: [1, 2, 3, 4, 5, 6], open_time: '09:00', close_time: '17:00',
  capacity: 1, lead_days: 1, max_advance_days: 90, location_mode: 'none', studio_address: null, technicians: [],
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const url = (id: string) => `/api/v1/cms/content/offerings/${id}`

export function OfferingPanel({ productId }: { productId: string }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['offering', productId],
    queryFn: async () => (await http.get<ApiResponse<Offering>>(url(productId))).data,
  })

  if (isLoading) return <div className="cms-card p-5"><Spinner /></div>
  if (error || !data) {
    return <div className="cms-card p-5 font-body text-sm text-[var(--s-danger)]" role="alert">{getErrorMessage(error)}</div>
  }
  return <OfferingForm key={productId} productId={productId} offering={data} />
}

function OfferingForm({ productId, offering }: { productId: string; offering: Offering }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { is_service: isService, candidates } = offering
  const [settings, setSettings] = useState<Settings>({ ...DEFAULTS, ...offering.settings })
  const [technicians, setTechnicians] = useState((offering.settings?.technicians ?? []).join(', '))
  const [relations, setRelations] = useState<Relation[]>(offering.relations)

  const set = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))
  const setRelation = (id: string, patch: Partial<Relation>) =>
    setRelations((list) => list.map((r) => (r.id === id ? { ...r, ...patch } : r)))
  const nameOf = (id: string) => candidates.find((c) => c.id === id)?.name ?? id
  const number = (value: string) => (value === '' ? null : Number(value))

  const save = useMutation({
    mutationFn: () => http.put(url(productId), {
      ...(isService && offering.booking_enabled
        ? {
            settings: {
              ...settings,
              lead_days: settings.lead_days ?? 0,
              technicians: technicians.split(',').map((t) => t.trim()).filter(Boolean),
            },
          }
        : {}),
      relations,
    }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['offering', productId] })
      toast.show({ message: 'Saved', variant: 'success' })
    },
    onError: (err) => toast.show({ message: 'Could not save', description: getErrorMessage(err), variant: 'error' }),
  })

  const field = (label: string, control: React.ReactNode) => (
    <label className="block space-y-1">
      <span className="cms-label">{label}</span>
      {control}
    </label>
  )
  const scheduled = settings.booking_type !== 'none'

  return (
    <section className="cms-card p-5 space-y-4" aria-label={isService ? 'Booking and add-ons' : 'Related services'}>
      {isService && (
        <div className="space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Booking</h3>
          {!offering.booking_enabled ? (
            <p className="font-body text-sm text-[var(--text-muted)]">Turn on the Booking add-on to let customers choose a date.</p>
          ) : (
            <>
              <div>
                <p className="cms-label">What the customer chooses</p>
                <Select
                  value={settings.booking_type}
                  onChange={(v) => set({ booking_type: v as BookingType })}
                  options={[
                    { value: 'none', label: 'Nothing (no date needed)' },
                    { value: 'slot', label: 'Date and time (e.g. photo session)' },
                    { value: 'deadline', label: 'A deadline (e.g. design work)' },
                    { value: 'preorder', label: 'A preorder start date (e.g. app development)' },
                  ]}
                />
              </div>

              {scheduled && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {settings.booking_type === 'slot' && (
                      <>
                        {field('Duration (minutes)', <input className="cms-input" placeholder="60" type="number" min={5} max={1440} value={settings.duration_minutes ?? ''} onChange={(e) => set({ duration_minutes: number(e.target.value) })} />)}
                        {field('Opens', <input className="cms-input" type="time" value={settings.open_time} onChange={(e) => set({ open_time: e.target.value })} />)}
                        {field('Closes', <input className="cms-input" type="time" value={settings.close_time} onChange={(e) => set({ close_time: e.target.value })} />)}
                      </>
                    )}
                    {field(settings.booking_type === 'slot' ? 'Bookings per time slot' : 'Bookings per day (empty = no limit)',
                      <input className="cms-input" placeholder="3" type="number" min={1} value={settings.capacity ?? ''} onChange={(e) => set({ capacity: number(e.target.value) })} />)}
                    {field('Days of notice', <input className="cms-input" placeholder="2" type="number" min={0} max={365} value={settings.lead_days} onChange={(e) => set({ lead_days: Number(e.target.value) })} />)}
                    {field('Bookable up to (days ahead)', <input className="cms-input" placeholder="90" type="number" min={1} max={730} value={settings.max_advance_days} onChange={(e) => set({ max_advance_days: Number(e.target.value) || 1 })} />)}
                  </div>

                  {settings.booking_type !== 'deadline' && (
                    <fieldset>
                      <legend className="cms-label">Open days</legend>
                      <div className="flex flex-wrap gap-3 mt-1">
                        {DAYS.map((day, i) => (
                          <label key={day} className="flex items-center gap-1.5 font-body text-sm">
                            <input
                              type="checkbox"
                              checked={settings.weekdays.includes(i)}
                              onChange={(e) => set({ weekdays: e.target.checked ? [...settings.weekdays, i].sort() : settings.weekdays.filter((d) => d !== i) })}
                            />
                            {day}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  <div>
                    <p className="cms-label">Location</p>
                    <Select
                      value={settings.location_mode}
                      onChange={(v) => set({ location_mode: v as Settings['location_mode'] })}
                      options={[
                        { value: 'none', label: 'Not needed' },
                        { value: 'customer', label: 'Customer gives an address' },
                        { value: 'studio', label: 'At our studio' },
                      ]}
                    />
                  </div>
                  {settings.location_mode === 'studio' && field('Studio address',
                    <input className="cms-input" placeholder="e.g. Jl. Braga No. 10, Bandung" value={settings.studio_address ?? ''} maxLength={500} onChange={(e) => set({ studio_address: e.target.value })} />)}
                  {field('Technicians or staff the customer can ask for (comma separated, optional)',
                    <input className="cms-input" placeholder="e.g. Rina, Dimas" value={technicians} onChange={(e) => setTechnicians(e.target.value)} />)}
                </>
              )}
            </>
          )}
        </div>
      )}

      <div className="space-y-2">
        <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">
          {isService ? 'Related products' : 'Related Services'}
        </h3>
        {!isService && (
          <p className="font-body text-xs text-[var(--text-muted)]">Installation, maintenance and other services sold with this product.</p>
        )}
        {relations.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 border border-[var(--cms-border)] rounded-lg px-3 py-2">
            <span className="flex-1 min-w-[140px] font-body text-sm">{nameOf(r.id)}</span>
            <label className="flex items-center gap-1.5 font-body text-xs">
              <input type="checkbox" checked={r.required} onChange={(e) => setRelation(r.id, { required: e.target.checked })} />
              {isService ? 'Required' : 'Service needs this product'}
            </label>
            <label className="flex items-center gap-1.5 font-body text-xs">
              Product discount %
              <input
                className="cms-input w-20"
                type="number"
                min={0}
                max={100}
                placeholder="10"
                value={r.discount_percent}
                onChange={(e) => setRelation(r.id, { discount_percent: Math.min(100, Math.max(0, Number(e.target.value))) })}
              />
            </label>
            <Button skin="cms" size="icon" variant="ghost" aria-label={`Remove ${nameOf(r.id)}`} onClick={() => setRelations((list) => list.filter((x) => x.id !== r.id))}>
              <Trash2 className="w-3.5 h-3.5 text-[var(--s-danger)]" />
            </Button>
          </div>
        ))}
        {candidates.length === 0 ? (
          <p className="font-body text-sm text-[var(--text-muted)]">{isService ? 'Add a product first.' : 'Add a service first.'}</p>
        ) : (
          <Select
            value=""
            onChange={(id) => { if (id) setRelations((list) => [...list, { id, required: false, discount_percent: 0 }]) }}
            options={[
              { value: '', label: isService ? 'Link a product…' : 'Link a service…' },
              ...candidates.filter((c) => !relations.some((r) => r.id === c.id)).map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        )}
      </div>

      <Button skin="cms" onClick={() => save.mutate()} disabled={save.isPending}>
        {save.isPending ? 'Saving…' : isService ? 'Save booking and links' : 'Save links'}
      </Button>
    </section>
  )
}
