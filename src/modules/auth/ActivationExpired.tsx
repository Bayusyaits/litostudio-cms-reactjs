import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { Button, FormField, HttpError, getErrorMessage } from '@litostudio/ui-cms'
import { authService } from '@/services/auth.service'
import { useCaptcha } from './useCaptcha'

/** The backend answers 410 once an unverified account is more than a day old. */
export const isActivationExpired = (err: unknown) => err instanceof HttpError && err.status === 410

export function ActivationExpired({ email: knownEmail = '' }: { email?: string }) {
  const [email, setEmail] = useState(knownEmail)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const captcha = useCaptcha()

  const request = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const token = captcha.take()
    if (token === null) return
    setSending(true)
    try {
      setMessage((await authService.requestActivation(email.trim(), token)).message)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      captcha.reset()
      setSending(false)
    }
  }

  return (
    <div className="space-y-4 text-center">
      <div className="flex justify-center">
        <Clock className="w-12 h-12 text-[var(--lito-gold)]" />
      </div>
      <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">Activation has expired</h2>
      {message ? (
        <p role="status" className="font-body text-sm text-[var(--text-muted)]">{message}</p>
      ) : (
        <>
          <p className="font-body text-sm text-[var(--text-muted)]">
            The account was not verified within 1 day. Ask customer service to activate it again.
          </p>
          <form onSubmit={request} className="space-y-3 text-left">
            <FormField label="Email" placeholder="you@company.com" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {captcha.box}
            {error && <p role="alert" className="font-body text-xs text-red-600">{error}</p>}
            <Button skin="cms" type="submit" className="w-full" loading={sending}>Request customer service</Button>
          </form>
        </>
      )}
      <Link to="/login" className="font-body text-sm text-[var(--lito-teal)] hover:underline block">Back to sign in</Link>
    </div>
  )
}
