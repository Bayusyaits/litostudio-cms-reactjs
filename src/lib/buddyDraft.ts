import { useEffect, useState } from 'react'
// A draft the Buddy wrote: handed to the form it belongs to through sessionStorage, read once by that form, then forgotten.
// The form announces when every field is filled, so the Buddy knows when it can be used again.
export interface BuddyProductDraft { mode?: 'new' | 'edit'; target_id?: string; name: string; description?: string; tags?: string[]; price?: number; variants?: Array<{ name: string; price?: number }>; related_services?: string[]
  sku?: string; weight_grams?: number; compare_at_price?: number; is_digital?: boolean; meta_title?: string; meta_description?: string
  category_id?: string; brand_id?: string; cover_image?: string; images?: string[] }
export type ContentFields = Record<string, string | number | string[]>
export type PendingDraft =
  | { kind: 'product'; mode: 'new' | 'edit'; target_id?: string; data: BuddyProductDraft }
  | { kind: 'content'; module: string; mode: 'new' | 'edit'; target_id?: string; data: ContentFields }

const KEY = 'buddy-draft'
export const BUDDY_APPLIED = 'buddy-applied'

export const BUDDY_PENDING = 'buddy-pending'
/** A form that is already open hears about a new draft through this event; one that is not open reads it when it mounts. */
export const saveBuddyDraft = (d: PendingDraft) => { sessionStorage.setItem(KEY, JSON.stringify(d)); window.dispatchEvent(new Event(BUDDY_PENDING)) }
export const announceApplied = () => window.dispatchEvent(new Event(BUDDY_APPLIED))

/** Reads the waiting draft only if it is meant for this form, and removes it so it is applied once. */
export function takeBuddyDraft(wants: (d: PendingDraft) => boolean): PendingDraft | null {
  const raw = sessionStorage.getItem(KEY)
  if (!raw) return null
  try {
    const d = JSON.parse(raw) as PendingDraft
    if (!wants(d)) return null
    sessionStorage.removeItem(KEY)
    return d
  } catch { sessionStorage.removeItem(KEY); return null }
}

/** The page that holds the form the draft belongs to. */
export const draftRoute = (d: PendingDraft): string => {
  const base = d.kind === 'product' ? 'products' : d.module
  return d.mode === 'edit' && d.target_id ? `/${base}/${d.target_id}/edit` : `/${base}/new`
}

/** A counter that changes whenever the Buddy hands over a draft, so a form can look again without being reopened. */
export function useBuddyPending(): number {
  const [n, setN] = useState(0)
  useEffect(() => { const f = () => setN((v) => v + 1); window.addEventListener(BUDDY_PENDING, f); return () => window.removeEventListener(BUDDY_PENDING, f) }, [])
  return n
}
