// Full-screen 2FA gate. The API sends users here (HTTP 428) when this session still has to pass the authenticator
// code, or when their organization requires 2FA and they haven't set it up. StepUpConfirmDialog does both jobs:
// it enrols a new authenticator when the account has none, otherwise it asks for the current code.
import { useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@litostudio/ui-cms'
import { StepUpConfirmDialog } from '@/components/StepUpConfirmDialog'
import { useAuthStore } from '@/stores/auth.store'

export default function TwoFactorGatePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { isAuthenticated, _hasHydrated, fullLogout } = useAuthStore()
  const setup = params.get('mode') === 'setup'
  const returnTo = params.get('returnTo')
  const done = useRef(false)
  const [open, setOpen] = useState(true)

  if (!_hasHydrated) return null
  if (!isAuthenticated) return <Navigate to="/login" replace />

  const destination = returnTo?.startsWith('/') && !returnTo.startsWith('/two-factor') ? returnTo : '/dashboard'

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--cms-surface-2)] px-4">
      <div className="cms-card p-8 max-w-md w-full text-center space-y-4">
        <ShieldCheck className="w-10 h-10 mx-auto text-[var(--lito-gold-deep)]" aria-hidden />
        <h1 className="font-display text-xl font-semibold text-[var(--text-primary)]">
          {setup ? 'Set up two-factor authentication' : 'Two-factor authentication'}
        </h1>
        <p className="font-body text-sm text-[var(--text-muted)]">
          {setup
            ? 'Your organization requires an authenticator app to use the CMS. Set it up once to continue.'
            : 'Your account is already connected to an authenticator app. Open it on your phone and enter the 6-digit code for this account.'}
        </p>
        {!setup && (
          <p className="font-body text-xs text-[var(--text-muted)]">
            Lost the phone or can’t find the entry? Ask an owner or admin of your organization to reset your 2FA in Settings → Security.
          </p>
        )}
        <div className="flex gap-2 justify-center">
          <Button skin="cms" onClick={() => setOpen(true)}>{setup ? 'Set up now' : 'Enter code'}</Button>
          <Button skin="cms" variant="ghost" onClick={() => fullLogout('/login')}>Sign out</Button>
        </div>
      </div>

      <StepUpConfirmDialog
        open={open}
        onClose={() => { if (!done.current) setOpen(false) }}
        onConfirmed={() => { done.current = true; navigate(destination, { replace: true }) }}
        title={setup ? 'Set up two-factor authentication' : 'Verify it’s you'}
        description={setup
          ? 'Scan the QR code with an authenticator app (Google Authenticator, Authy, 1Password…) and enter the code it shows.'
          : 'Open your authenticator app and enter the current 6-digit code.'}
      />
    </div>
  )
}
