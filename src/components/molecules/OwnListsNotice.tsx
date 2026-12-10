import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useOwnLists } from '@/hooks/useOwnLists'

export function OwnListsNotice() {
  if (useOwnLists()) return null
  return (
    <div className="cms-card mx-6 mt-6 flex flex-wrap items-center gap-3 p-3">
      <Lock className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
      <p className="font-body text-sm text-[var(--text-muted)] flex-1">
        Your own categories, labels, tags and brands are included from the Business plan. Saved ones are kept and hidden until you upgrade or pay.
      </p>
      <Link to="/settings/billing" className="cms-btn cms-btn-primary">View plan and billing</Link>
    </div>
  )
}
