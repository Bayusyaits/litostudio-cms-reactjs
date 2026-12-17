// The Settings page: one heading and tabs; each tab is its own address, so links and role rules keep working.
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth.store'

const TABS = [
  { to: '/settings', label: 'General' },
  { to: '/settings/design', label: 'Design' },
  { to: '/settings/languages', label: 'Languages' },
  { to: '/settings/security', label: 'Security' },
  { to: '/settings/activity', label: 'Activity' },
]

export default function SettingsTabs() {
  const role = useAuthStore((s) => s.user?.org_role)
  const { pathname } = useLocation()
  // Editors and viewers manage only their own sign-in security.
  const tabs = role === 'editor' || role === 'viewer' ? TABS.filter((t) => t.to === '/settings/security') : TABS.filter((t) => t.to !== '/settings/activity' || role === 'owner')
  if (!tabs.some((t) => t.to === pathname)) return <Navigate to="/settings/security" replace />

  return (
    <div className="h-full overflow-y-auto">
      <div className="px-8 pt-8 max-w-[760px]">
        <h1 className="font-display text-[28px] font-normal text-[var(--text-muted)] m-0">Settings</h1>
        <nav aria-label="Settings sections" className="flex gap-6 border-b border-[var(--lito-border)] mt-4 mb-6">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end className={({ isActive }) => `py-2 -mb-px border-b-2 font-body text-sm no-underline ${isActive ? 'border-[var(--lito-teal)] text-[var(--text-primary)] font-semibold' : 'border-transparent text-[var(--text-muted)]'}`}>
              {t.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  )
}
