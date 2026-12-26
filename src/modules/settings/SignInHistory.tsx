// The user's recent sign-ins: when, which device, and where from (city, country, coordinates), like the list in Claude Desktop.
import { useQuery } from '@tanstack/react-query'
import { formatDateTime, formatPlace } from '@litostudio/ui-cms'
import { devicesService } from '@/services/devices.service'

export function SignInHistory() {
  const { data = [], isLoading, isError } = useQuery({ queryKey: ['auth-sign-in-history'], queryFn: devicesService.history, staleTime: 30_000 })
  if (isLoading) return <p className="font-body text-xs text-[var(--text-muted)]">Loading sign-ins…</p>
  if (isError) return <p className="font-body text-xs text-[var(--text-muted)]">Sign-in history could not be loaded.</p>
  if (data.length === 0) return <p className="font-body text-xs text-[var(--text-muted)]">No sign-ins recorded yet.</p>
  return (
    <ul className="divide-y divide-[var(--lito-border)] m-0 p-0 list-none">
      {data.map((s) => {
        const { label, coords } = formatPlace(s)
        return (
          <li key={s.id} className="py-3 first:pt-0 last:pb-0">
            <div className="font-body text-[13px] font-medium text-[var(--text-muted)]">
              {label ?? 'Location unknown'}
              <span className="font-normal"> · {[s.browser, s.operating_system].filter(Boolean).join(' on ') || 'Unknown device'}</span>
            </div>
            <div className="font-body text-[11px] text-[var(--text-muted)]">
              {formatDateTime(s.created_at)}{s.ip_address ? ` · ${s.ip_address}` : ''}{coords ? ` · ${coords}` : ''}
              {s.revoked_at ? ' · signed out' : ''}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

const APPS = { cms: 'CMS', cms_superadmin: 'Superadmin', android: 'Android app', website: 'Website' } as const

/** Wrong-password attempts on this account in the last 30 days. */
export function FailedSignIns() {
  const { data = [], isLoading, isError } = useQuery({ queryKey: ['auth-failed-sign-ins'], queryFn: devicesService.failed, staleTime: 30_000 })
  if (isLoading) return <p className="font-body text-xs text-[var(--text-muted)]">Loading attempts…</p>
  if (isError) return <p className="font-body text-xs text-[var(--text-muted)]">Failed attempts could not be loaded.</p>
  if (data.length === 0) return <p className="font-body text-xs text-[var(--text-muted)]">No failed attempts in the last 30 days.</p>
  return (
    <ul className="divide-y divide-[var(--lito-border)] m-0 p-0 list-none">
      {data.map((s) => {
        const { label, coords } = formatPlace(s)
        return (
          <li key={s.id} className="py-3 first:pt-0 last:pb-0">
            <div className="font-body text-[13px] font-medium text-[var(--text-muted)]">
              {label ?? 'Location unknown'}
              <span className="font-normal"> · {[s.browser, s.operating_system].filter(Boolean).join(' on ') || 'Unknown device'} · {APPS[s.app]}</span>
            </div>
            <div className="font-body text-[11px] text-[var(--text-muted)]">
              {formatDateTime(s.created_at)}{s.ip_address ? ` · ${s.ip_address}` : ''}{coords ? ` · ${coords}` : ''}
              {s.blocked ? ' · refused while locked' : ' · wrong password'}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
