import { BadgeCheck } from 'lucide-react'

/** The check mark shown next to a business or person a super admin has verified. */
export function VerifiedBadge({ label, size = 14 }: { label: string; size?: number }) {
  return <BadgeCheck size={size} className="shrink-0 text-[var(--lito-teal)]" aria-label={label} role="img"><title>{label}</title></BadgeCheck>
}
