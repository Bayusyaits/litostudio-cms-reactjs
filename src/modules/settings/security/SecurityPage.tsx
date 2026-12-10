/**
 * SecurityPage — /settings/security — two-factor authentication (authenticator app).
 *  • Everyone: turn 2FA on/off for their own account.
 *  • Owner/admin: require 2FA for every member, see who has it on, reset a member who lost their phone.
 * The server enforces all of it (HTTP 428 until the session passes the code); this page is just the controls.
 * Sensitive steps (turn off, require for all, reset a member) re-ask for a fresh code first (StepUpConfirmDialog).
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck, ShieldOff } from 'lucide-react'
import { Button, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import { StepUpConfirmDialog } from '@/components/StepUpConfirmDialog'
import { twoFactorService, type TwoFactorMember } from '@/services/twoFactor.service'

type Pending =
  | { kind: 'enable' }
  | { kind: 'disable' }
  | { kind: 'require'; value: boolean }
  | { kind: 'reset'; member: TwoFactorMember }

const COPY: Record<Pending['kind'], { title: string; description: string }> = {
  enable:  { title: 'Turn on two-factor authentication', description: 'Scan the QR code with an authenticator app and enter the code it shows.' },
  disable: { title: 'Turn off two-factor authentication', description: 'Enter the current code from your authenticator app to confirm.' },
  require: { title: 'Change the 2FA requirement', description: 'Enter the current code from your authenticator app to confirm.' },
  reset:   { title: 'Reset a member’s 2FA', description: 'Enter the current code from your authenticator app to confirm.' },
}

export default function SecurityPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const myId = useAuthStore((s) => s.user?.id)
  const [pending, setPending] = useState<Pending | null>(null)

  const statusQ = useQuery({ queryKey: ['2fa', 'status'], queryFn: twoFactorService.status })
  const status = statusQ.data
  const membersQ = useQuery({ queryKey: ['2fa', 'members'], queryFn: twoFactorService.members, enabled: !!status?.can_manage_policy })

  const refresh = () => { void qc.invalidateQueries({ queryKey: ['2fa'] }) }
  const onError = (err: unknown) => toast.show({ message: 'Could not complete that', description: getErrorMessage(err), variant: 'error' })

  const run = useMutation({
    mutationFn: async (p: Pending) => {
      if (p.kind === 'disable') return twoFactorService.disableMine()
      if (p.kind === 'require') return twoFactorService.setPolicy(p.value)
      if (p.kind === 'reset') return twoFactorService.resetMember(p.member.user_id)
      return null // 'enable' is completed by the dialog itself (enrol + verify)
    },
    onSuccess: (_r, p) => {
      refresh()
      toast.show({
        message: p.kind === 'enable' ? 'Two-factor authentication is on'
          : p.kind === 'disable' ? 'Two-factor authentication is off'
          : p.kind === 'require' ? (p.value ? '2FA is now required for all members' : '2FA is no longer required')
          : 'Member’s 2FA was reset',
        variant: 'success',
      })
    },
    onError,
  })

  if (statusQ.isLoading) return <div className="p-6 font-body text-sm text-[var(--text-muted)]">Loading…</div>
  if (statusQ.isError || !status) return <div className="p-6 font-body text-sm text-[var(--s-danger)]" role="alert">{getErrorMessage(statusQ.error)}</div>

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[var(--lito-gold)]" /> Security
        </h1>
        <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">Protect sign-in with a code from an authenticator app.</p>
      </div>

      <section className="cms-card p-5 space-y-3" aria-labelledby="my-2fa">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="my-2fa" className="font-body text-sm font-semibold text-[var(--text-primary)]">Your account</h2>
            <p className="font-body text-sm text-[var(--text-muted)] mt-1">
              {status.enabled
                ? 'Connected: an authenticator app is linked to your account. You will be asked for its code each time you sign in.'
                : 'Not connected. Select Turn on, scan the QR code with an authenticator app, then enter the code it shows.'}
            </p>
            {status.enabled && status.org_requires_2fa && (
              <p className="font-body text-xs text-[var(--text-muted)] mt-1">Your organization requires it, so it can’t be turned off.</p>
            )}
          </div>
          {status.enabled
            ? <Button skin="cms" variant="secondary" disabled={status.org_requires_2fa} leftIcon={<ShieldOff className="w-4 h-4" />} loading={run.isPending && run.variables?.kind === 'disable'} onClick={() => run.mutate({ kind: 'disable' })}>Turn off</Button>
            : <Button skin="cms" leftIcon={<ShieldCheck className="w-4 h-4" />} onClick={() => setPending({ kind: 'enable' })}>Turn on</Button>}
        </div>
      </section>

      {status.can_manage_policy && (
        <section className="cms-card p-5 space-y-4" aria-labelledby="org-2fa">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="org-2fa" className="font-body text-sm font-semibold text-[var(--text-primary)]">Require for everyone</h2>
              <p className="font-body text-sm text-[var(--text-muted)] mt-1">
                {status.org_requires_2fa
                  ? 'Every member must use an authenticator app. Members without one are asked to set it up at their next sign-in.'
                  : 'Members choose for themselves. Turn this on to make 2FA mandatory for every member.'}
              </p>
              {!status.org_requires_2fa && !status.enabled && (
                <p className="font-body text-xs text-[var(--text-muted)] mt-1">Turn on 2FA for your own account first.</p>
              )}
            </div>
            <Button skin="cms" variant={status.org_requires_2fa ? 'secondary' : 'primary'}
              disabled={!status.org_requires_2fa && !status.enabled}
              onClick={() => setPending({ kind: 'require', value: !status.org_requires_2fa })}>
              {status.org_requires_2fa ? 'Stop requiring' : 'Require for all members'}
            </Button>
          </div>

          <div className="border-t border-[var(--lito-border)] pt-3">
            <h3 className="font-body text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide mb-2">Members</h3>
            {membersQ.isLoading && <p className="font-body text-sm text-[var(--text-muted)]">Loading members…</p>}
            {membersQ.isError && <p className="font-body text-sm text-[var(--s-danger)]" role="alert">{getErrorMessage(membersQ.error)}</p>}
            <ul className="divide-y divide-[var(--lito-border)]">
              {(membersQ.data ?? []).map((m) => (
                <li key={m.user_id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="font-body text-sm text-[var(--text-primary)] truncate">{m.full_name ?? m.email ?? m.user_id}</p>
                    <p className="font-body text-xs text-[var(--text-muted)] truncate">{m.email} · {m.role}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-body text-xs font-medium ${m.two_factor_enabled ? 'text-[var(--s-pub-fg)]' : 'text-[var(--text-muted)]'}`}>
                      {m.two_factor_enabled ? '2FA on' : '2FA off'}
                    </span>
                    {m.two_factor_enabled && m.user_id !== myId && (
                      <Button skin="cms" variant="ghost" size="sm" onClick={() => setPending({ kind: 'reset', member: m })}>Reset</Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {pending && (
        <StepUpConfirmDialog
          open
          title={COPY[pending.kind].title}
          description={COPY[pending.kind].description}
          onClose={() => setPending(null)}
          onConfirmed={() => run.mutate(pending)}
        />
      )}
    </div>
  )
}
