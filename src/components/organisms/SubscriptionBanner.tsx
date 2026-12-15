import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { orgService, planPaymentService, type SubscriptionState } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'

/** Reminder window mirrors the backend (7d monthly / 30d yearly); the API only sends days_left, so show from 30d. */
const SHOW_REMINDER_WITHIN_DAYS = 30

function message(s: SubscriptionState): { tone: 'warn' | 'bad'; text: string } | null {
  const op = s.open_payment
  if (op?.status === 'pending') return { tone: 'warn', text: `Waiting for your ${op.plan_key} payment — complete it before ${new Date(op.expires_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}.` }
  if (op?.status === 'awaiting_verification') return { tone: 'warn', text: `Your ${op.plan_key} transfer is awaiting verification.` }
  if (s.plan === 'free' || s.days_left === null) return null
  if (s.status === 'blocked') return { tone: 'bad', text: `Your ${s.plan} plan is blocked — payment is overdue. Paid features are locked on the CMS and your website.` }
  if (s.status === 'expired') return { tone: 'bad', text: `Your ${s.plan} plan has expired. Paid features are locked; pay within ${s.grace_days} days of expiry to avoid being blocked.` }
  if (s.days_left <= SHOW_REMINDER_WITHIN_DAYS) return { tone: 'warn', text: `Your ${s.plan} plan ends in ${Math.max(s.days_left, 0)} day${s.days_left === 1 ? '' : 's'}. Renew to keep your plan and add-ons.` }
  return null
}

export function SubscriptionBanner() {
  // Billing is the owner's: the API refuses these calls for other roles, and a 403 leaves the page.
  const isOwner = useAuthStore((st) => ['owner', 'admin'].includes(st.user?.org_role ?? st.user?.role ?? ''))
  const { data } = useQuery({
    enabled: isOwner,
    queryKey: ['subscription'],
    queryFn: planPaymentService.getSubscription,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    retry: false,
  })
  const sales = useQuery({ enabled: isOwner, queryKey: ['billing', 'contact-sales'], queryFn: orgService.getSalesRequest, staleTime: 60_000, retry: false })
  const msg = data ? message(data) : null
  if (!isOwner) return null
  if (data && !msg && sales.data?.requested && data.plan !== 'enterprise') {
    return (
      <div role="status" className="px-5 py-[7px] border-b text-center bg-[rgba(212,168,83,0.10)] border-[rgba(212,168,83,0.20)] text-[var(--lito-gold-deep)]">
        <p className="font-body text-xs m-0">
          Your Enterprise request is waiting for sales confirmation. Until then your current plan applies.{' '}
          <Link to="/settings/billing" className="underline font-semibold">View</Link>
        </p>
      </div>
    )
  }
  if (!data || !msg) return null
  const to = `/onboarding/payment?plan=${encodeURIComponent(data.open_payment?.plan_key ?? data.pending_plan ?? data.plan)}`
  const color = msg.tone === 'bad'
    ? 'bg-[rgba(220,70,70,0.10)] border-[rgba(220,70,70,0.25)] text-[#b3261e]'
    : 'bg-[rgba(212,168,83,0.10)] border-[rgba(212,168,83,0.20)] text-[var(--lito-gold-deep)]'
  return (
    <div role="status" className={`px-5 py-[7px] border-b text-center ${color}`}>
      <p className="font-body text-xs m-0">
        {msg.text}{' '}
        <Link to={to} className="underline font-semibold">{data.open_payment?.status === 'awaiting_verification' ? 'View' : 'Pay now'}</Link>
      </p>
    </div>
  )
}
