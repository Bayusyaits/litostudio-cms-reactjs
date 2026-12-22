import { useState } from 'react'
import { Chrome } from 'lucide-react'
import { Button, getErrorMessage, loadGoogleAccountHint } from '@litostudio/ui-cms'
import { authService } from '@/services/auth.service'

interface Props {
  /** Label used when no Google account is remembered in this browser. */
  label: string
  onError: (message: string | null) => void
  /** Called right before redirecting to Google (e.g. to persist returnTo). */
  beforeRedirect?: () => void
  /** Sign-in pages pass the typed email: it must be registered before Google opens. Sign-up pages omit it. */
  signInEmail?: () => string
  /** Sign-up pages pass the state of their consent checkbox: Google never opens until it is ticked. */
  consent?: { accepted: boolean }
  /** Tells the page when the redirect is starting, so it can switch its own form off. */
  onBusyChange?: (busy: boolean) => void
}

/**
 * Shared Google button for Login and Register.
 * If this browser previously signed in with Google, shows "Continue as {name}"
 * plus "Use a different Google account". Both routes use the same PKCE flow;
 * Supabase creates the user on first sign-in, so login and signup are one path.
 */
export function GoogleAuthButton({ label, onError, beforeRedirect, signInEmail, consent, onBusyChange }: Props) {
  const [loading, setLoadingState] = useState(false)
  const setLoading = (v: boolean) => { setLoadingState(v); onBusyChange?.(v) }
  const [account] = useState(() => loadGoogleAccountHint('cms'))

  const start = async (forceChooser: boolean) => {
    if (consent && !consent.accepted) {
      onError('Please accept the Terms of Service and the Privacy Policy first.')
      return
    }
    // The backend refuses a brand-new Google account that did not agree, so the answer travels with the sign-up.
    if (consent) sessionStorage.setItem('oauth_accept_terms', '1')
    else sessionStorage.removeItem('oauth_accept_terms')
    setLoading(true)
    onError(null)
    try {
      if (signInEmail) {
        const email = (account && !forceChooser ? account.email : signInEmail()).trim()
        if (!email) {
          onError('Enter your email below, then continue with Google.')
          setLoading(false)
          return
        }
        await authService.checkEmail(email)
      }
      beforeRedirect?.()
      sessionStorage.setItem('oauth_intent', signInEmail ? 'signin' : 'signup')
      await authService.loginWithGoogle(
        account && !forceChooser
          ? { loginHint: account.email }
          : forceChooser ? { selectAccount: true } : undefined,
      )
    } catch (err) {
      onError(getErrorMessage(err))
      setLoading(false)
    }
  }

  const chooserLink = (
    <button
      type="button"
      onClick={() => void start(true)}
      disabled={loading}
      className="w-full font-body text-xs text-[var(--text-muted)] hover:underline disabled:opacity-60"
    >
      Use a different Google account
    </button>
  )

  if (!account) {
    return (
      <div className="space-y-2">
        <Button skin="cms"
          variant="secondary"
          className="w-full"
          leftIcon={<Chrome className="w-4 h-4" />}
          loading={loading}
          onClick={() => void start(false)}
        >
          {label}
        </Button>
        {chooserLink}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void start(false)}
        disabled={loading}
        className="w-full flex items-center gap-3 rounded-lg border border-[var(--lito-border)] bg-[var(--cms-card-bg)] text-[var(--text-primary)] px-3 py-2.5 text-left cursor-pointer hover:bg-[var(--lito-cream-alt)] disabled:opacity-60"
      >
        {account.avatarUrl ? (
          <img src={account.avatarUrl} alt="" referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover" />
        ) : (
          <span className="w-9 h-9 rounded-full bg-[var(--lito-teal)] text-white flex items-center justify-center font-semibold">
            {account.name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="flex-1 min-w-0">
          <span className="block font-body text-sm font-semibold text-[var(--text-primary)] truncate">
            {loading ? 'Redirecting…' : `Continue as ${account.name.split(/\s+/)[0]}`}
          </span>
          <span className="block font-body text-xs text-[var(--text-muted)] truncate">{account.email}</span>
        </span>
        <Chrome className="w-4 h-4 shrink-0" aria-hidden />
      </button>
      {chooserLink}
    </div>
  )
}
