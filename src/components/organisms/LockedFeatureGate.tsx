// Shows an upgrade notice instead of a page whose menu entry is locked (plan or add-on), also for typed URLs.
import { useMenuTree } from '@/hooks/useMenuTree'
import { Link, useLocation } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useWebsiteStore } from '@litostudio/ui-cms'

export function LockedFeatureGate({ children }: { children: React.ReactNode }) {
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const { pathname } = useLocation()
  const { data } = useMenuTree(siteId)

  // The most specific menu entry decides, so /settings/billing is not judged by /settings.
  const entry = (data ?? [])
    .flatMap((section) => section.children)
    .filter((n) => pathname === n.path || pathname.startsWith(`${n.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]
  if (!entry?.locked) return children

  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="cms-card max-w-md p-8 text-center space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--lito-cream-alt)]">
          <Lock className="h-5 w-5 text-[var(--text-muted)]" aria-hidden />
        </div>
        <h1 className="font-display text-xl font-bold text-[var(--text-primary)]">{entry.label} is locked</h1>
        <p className="font-body text-sm text-[var(--text-muted)]">{entry.lockReason ?? 'Your plan does not include this feature.'}</p>
        <div className="flex justify-center gap-2 pt-1">
          <Link to="/settings/billing" className="cms-btn cms-btn-primary">View plan and billing</Link>
          <Link to="/addons" className="cms-btn">Add-ons</Link>
        </div>
      </div>
    </div>
  )
}
