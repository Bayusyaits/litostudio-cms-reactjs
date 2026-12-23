// The shop's opening hours, holidays and time zone. One record on the organization: the live chat, the Organization tab and
// Shipping Origins all show and edit this same card (same query key, so a save updates every open copy).
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, FormField, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { chatService, type ChatHours } from '@/services/chat.service'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const HOURS_KEY = ['business-hours'] as const

export function OpeningHoursCard({ note }: { note?: string }) {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: HOURS_KEY, queryFn: () => chatService.hours() })
  const [hours, setHours] = useState<ChatHours | null>(null)
  const [holiday, setHoliday] = useState('')
  useEffect(() => { if (q.data) setHours(q.data) }, [q.data])
  const save = useMutation({
    mutationFn: (h: ChatHours) => chatService.saveHours(h),
    onSuccess: (data) => { qc.setQueryData(HOURS_KEY, data); toast.show({ message: 'Opening hours saved.', variant: 'success' }) },
    onError: (e) => toast.show({ message: getErrorMessage(e), variant: 'error' }),
  })
  if (!hours) return <p className="font-body text-sm text-[var(--text-muted)]">Loading opening hours…</p>
  const toggleDay = (d: number) => setHours({ ...hours, days: hours.days.includes(d) ? hours.days.filter((x) => x !== d) : [...hours.days, d].sort() })
  const addHoliday = () => { if (/^\d{4}-\d{2}-\d{2}$/.test(holiday) && !hours.holidays.includes(holiday)) { setHours({ ...hours, holidays: [...hours.holidays, holiday].sort() }); setHoliday('') } }

  return (
    <section className="rounded-[10px] border border-[var(--lito-border)] p-4 space-y-3">
      <div>
        <h3 className="font-body text-sm font-semibold">Opening hours</h3>
        <p className="font-body text-xs text-[var(--text-muted)]">{note ?? 'Used by the live chat auto messages and shown wherever your shop hours matter. Edit them here, in Live Chat, or in Shipping Origins: it is the same record.'}</p>
      </div>
      <label className="flex items-center gap-2 font-body text-sm"><input type="checkbox" checked={hours.enabled} onChange={(e) => setHours({ ...hours, enabled: e.target.checked })} />Use opening hours (otherwise the shop is always open)</label>
      {hours.enabled && (<>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Opens" type="time" value={hours.open_time} onChange={(e) => setHours({ ...hours, open_time: e.target.value })} />
          <FormField label="Closes" type="time" value={hours.close_time} onChange={(e) => setHours({ ...hours, close_time: e.target.value })} />
        </div>
        <FormField label="Time zone" placeholder="Asia/Jakarta" value={hours.tz} onChange={(e) => setHours({ ...hours, tz: e.target.value })} hint="An IANA name such as Asia/Jakarta or Asia/Makassar." />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Working days">
          {DAYS.map((d, i) => <button key={d} type="button" onClick={() => toggleDay(i)} aria-pressed={hours.days.includes(i)}
            className={`px-2.5 py-1 rounded-full border text-xs font-body ${hours.days.includes(i) ? 'bg-[var(--lito-accent,#1f6feb)] text-white border-transparent' : 'border-[var(--lito-border)]'}`}>{d}</button>)}
        </div>
        <div className="flex items-end gap-2">
          <FormField label="Holiday" type="date" value={holiday} onChange={(e) => setHoliday(e.target.value)} />
          <Button skin="cms" variant="secondary" size="sm" onClick={addHoliday}>Add</Button>
        </div>
        {hours.holidays.length > 0 && <ul className="flex flex-wrap gap-2">{hours.holidays.map((h) => (
          <li key={h} className="text-xs font-body rounded-full border border-[var(--lito-border)] px-2 py-1">{h}
            <button type="button" aria-label={`Remove ${h}`} className="ml-1" onClick={() => setHours({ ...hours, holidays: hours.holidays.filter((x) => x !== h) })}>x</button></li>))}</ul>}
      </>)}
      <Button skin="cms" size="sm" disabled={save.isPending} onClick={() => save.mutate(hours)}>{save.isPending ? 'Saving…' : 'Save opening hours'}</Button>
    </section>
  )
}
