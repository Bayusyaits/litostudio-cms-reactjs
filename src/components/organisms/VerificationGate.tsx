// Pages whose changes need a verified business show this notice until a super admin has approved the business.
// The API refuses the changes too; this just explains why. A failed or slow check shows the page.
import { Link, useLocation } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import { useVerification } from '@/hooks/useVerification'

/** Keep in step with VERIFIED_ONLY in apps/backend/src/shared/verificationGate.ts. */
const GATED: { path: string; label: string }[] = [
  { path: '/settings/website-connection', label: 'Website connection' },
  { path: '/domains', label: 'Domains' },
  { path: '/deployments', label: 'Deployments' },
]

export function VerificationGate({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  const { data } = useVerification()
  const gated = GATED.find((g) => pathname === g.path || pathname.startsWith(`${g.path}/`))
  if (!gated || !data || data.business?.verified_at) return children
  const waiting = data.business?.status === 'pending'

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="cms-card max-w-md p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--lito-cream-alt)]">
          <BadgeCheck className="h-5 w-5 text-[var(--text-muted)]" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">{gated.label} needs a verified business</h1>
        <p className="font-body text-sm text-[var(--text-muted)]">
          {waiting
            ? 'Your business details are with the platform team. This page opens as soon as they are approved.'
            : data.business?.status === 'rejected'
              ? 'Your last request was not approved. Fix the details and send them again.'
              : 'Send your business details once. After a super admin approves them, this page is yours to use.'}
        </p>
        <div className="flex justify-center pt-1">
          <Link to="/account/organization" className="cms-btn cms-btn-primary">{waiting ? 'See the request' : 'Verify your business'}</Link>
        </div>
      </div>
    </div>
  )
}
