// Display helpers for the accounting views. Dates are Asia/Jakarta calendar days, like the server's; the server
// resolves every preset (accounting.logic.ts periodRange), so nothing here works out a date range.
import type { BadgeVariant } from '@litostudio/ui-cms'
import type { AcctType, PaymentMethod, Period, RangeParams, Settlement } from '@/services/accounting.service'

export const TZ = 'Asia/Jakarta'
/** StatCard value size for money, which is longer than a count. */
export const MONEY_CLASS = 'text-[26px]'

export const TYPE_LABEL: Record<AcctType | 'mixed', string> = {
  product: 'Product', digital: 'Digital', service: 'Service', package: 'Package', project: 'Project', other: 'Other', mixed: 'Mixed',
}
export const TYPE_LABEL_PLURAL: Record<AcctType, string> = {
  product: 'Products', digital: 'Digital products', service: 'Services', package: 'Packages', project: 'Projects', other: 'Other items',
}

/** A preset, or a custom pair of dates (inclusive). */
export type RangeSel = { period: Period } | { period: 'custom'; from: string; to: string }

export const PERIOD_LABEL: Record<Period, string> = {
  today: 'Today', yesterday: 'Yesterday', week: 'This week', month: 'This month', quarter: 'This quarter', year: 'This year',
}
export const PERIOD_OPTIONS = (Object.keys(PERIOD_LABEL) as Period[]).map((value) => ({ value, label: PERIOD_LABEL[value] }))
export const isPeriod = (v: string | null | undefined): v is Period => !!v && v in PERIOD_LABEL

export const rangeParams = (r: RangeSel): RangeParams => (r.period === 'custom' ? { from_date: r.from, to_date: r.to } : { period: r.period })
export const rangeValid = (r: RangeSel): boolean => r.period !== 'custom' || (!!r.from && !!r.to && r.from <= r.to)
export const rangeKey = (r: RangeSel): string => (r.period === 'custom' ? `${r.from}_${r.to}` : r.period)

/** Change against the period before, in whole percent; null when there is nothing to compare with. */
export function percentChange(now: number, before: number): number | null {
  return before ? Math.round(((now - before) / Math.abs(before)) * 100) : null
}

const monthShort = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' })
const dayFull = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
const monthFull = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const at = (key: string) => new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`)
/** Short axis label: the day of the month, or the month name. */
export const axisLabel = (unit: 'day' | 'month', key: string): string => (unit === 'day' ? String(Number(key.slice(8))) : monthShort.format(at(key)))
/** Full label for the tooltip. */
export const pointLabel = (unit: 'day' | 'month', key: string): string => (unit === 'day' ? dayFull : monthFull).format(at(key))
/** "1 Dec 2026 - 31 Dec 2026" */
export const rangeText = (from: string, to: string): string => (from === to ? dayFull.format(at(from)) : `${dayFull.format(at(from))} - ${dayFull.format(at(to))}`)

export const wibDate = (iso: string): string =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

export const SETTLEMENT: Record<Settlement, { label: string; variant: BadgeVariant }> = {
  received: { label: 'Received', variant: 'success' },
  unpaid: { label: 'Unpaid', variant: 'warning' },
  void: { label: 'Void', variant: 'default' },
}

export const METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' }, { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'card', label: 'Card' },
  { value: 'e_wallet', label: 'E-wallet' }, { value: 'other', label: 'Other' },
]
