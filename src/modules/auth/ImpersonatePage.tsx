// Landing page of the super admin "Manage in CMS" button: /impersonate#token=…&expires=…
// The token travels in the URL fragment, which browsers never send to a server.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { http, useOrgStore, useWebsiteStore } from '@litostudio/ui-cms'
import type { SessionResponse } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'

export default function ImpersonatePage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.hash.slice(1))
    const token = params.get('token')
    const expiresAt = Date.parse(params.get('expires') ?? '')
    window.history.replaceState(null, '', window.location.pathname)
    if (!token || Number.isNaN(expiresAt)) {
      setError('This support link is not valid. Start again from the super admin app.')
      return
    }

    http.get<SessionResponse>('/api/v1/auth/session', { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        useOrgStore.getState().clearOrg()
        useWebsiteStore.getState().clearSites()
        useAuthStore.getState().startSupport(res.data, token, expiresAt)
        navigate('/dashboard', { replace: true })
      })
      .catch(() => setError('This support session has ended or expired. Start again from the super admin app.'))
  }, [navigate])

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <p className="font-body text-sm text-[var(--text-muted)]" role={error ? 'alert' : 'status'}>
        {error ?? 'Opening support session…'}
      </p>
    </div>
  )
}
