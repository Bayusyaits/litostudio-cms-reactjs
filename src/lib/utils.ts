import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { formatDistanceToNow, parseISO } from 'date-fns'
import { formatDateTime } from '@litostudio/ui-cms'

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Saves a file the API returned. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })
const MONEY = new Map<string, Intl.NumberFormat>()
/** Any currency: IDR reads as Indonesian with no decimals, the rest as US English with 2. */
export function formatMoney(n: number, currency?: string | null): string {
  const cur = currency || 'IDR'
  let f = MONEY.get(cur)
  if (!f) { f = new Intl.NumberFormat(cur === 'IDR' ? 'id-ID' : 'en-US', { style: 'currency', currency: cur, maximumFractionDigits: cur === 'IDR' ? 0 : 2 }); MONEY.set(cur, f) }
  return f.format(n)
}

/** Rupiah, no decimals — e.g. "Rp 111.000". */
export function formatIdr(n: number): string {
  return IDR.format(n)
}

export function formatDate(dateStr: string | null | undefined): string {
  return formatDateTime(dateStr) || '—'
}

export function formatRelative(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true })
  } catch {
    return '—'
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return `${text.slice(0, maxLength)}…`
}

export function isImageMime(mimeType: string): boolean {
  return mimeType.startsWith('image/')
}

export function isVideoMime(mimeType: string): boolean {
  return mimeType.startsWith('video/')
}

/** ISO timestamp → <input type="datetime-local"> value (browser's local time). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
