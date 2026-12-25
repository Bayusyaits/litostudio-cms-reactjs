import type { InputHTMLAttributes } from 'react'
import { forwardRef } from 'react'

// The platform's own documents, published by PT Maria Karya Indonesia on the marketing site.
// Set VITE_LEGAL_BASE_URL in the CMS env to point somewhere else (staging, a different domain).
const LEGAL_BASE = ((import.meta.env.VITE_LEGAL_BASE_URL as string | undefined) || 'https://litostudio.id').replace(/\/$/, '')
const LINK = 'text-[var(--lito-teal)] hover:underline'

function Documents() {
  return (
    <>
      <a href={`${LEGAL_BASE}/terms`} target="_blank" rel="noopener noreferrer" className={LINK}>Terms of Service</a>
      {' '}and{' '}
      <a href={`${LEGAL_BASE}/privacy`} target="_blank" rel="noopener noreferrer" className={LINK}>Privacy Policy</a>
      {' '}of PT Maria Karya Indonesia (Lito Studio)
    </>
  )
}

/** Sign-up: an unticked box the person must tick themselves. Never pre-checked. */
export const ConsentCheckbox = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { error?: string }>(
  ({ error, ...props }, ref) => (
    <div className="space-y-1">
      <label className="flex items-start gap-2 font-body text-xs text-[var(--text-muted)] cursor-pointer">
        <input ref={ref} type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--lito-teal)]" {...props} />
        <span>I have read and agree to the <Documents />.</span>
      </label>
      {error && <p className="font-body text-xs text-red-600" role="alert">{error}</p>}
    </div>
  ),
)
ConsentCheckbox.displayName = 'ConsentCheckbox'

/** Sign-in: the person already agreed when they signed up, so this only reminds them. */
export function ConsentNotice() {
  return (
    <p className="font-body text-center text-xs text-[var(--text-muted)]">
      By continuing you agree to the <Documents />.
    </p>
  )
}
