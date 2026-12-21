/**
 * WebsiteConnectionPage — /settings/website-connection — everything a website deployment needs:
 * the site's client id (NUXT_CLIENT_ID) and long-lived access tokens (NUXT_ACCESS_TOKEN).
 * A token is shown ONCE, right after it is generated; only its prefix is stored readable.
 * API: GET /cms/sites/:id/connection, GET|POST|DELETE /cms/sites/:id/tokens (admin/owner).
 */
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound } from 'lucide-react'
import { Button, Input, getErrorMessage, siteConnectionService, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import type { CreatedSiteAccessToken } from '@litostudio/ui-cms'

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

function CopyBox({ label, value }: { label: string; value: string }) {
  const toast = useToast()
  return (
    <div className="rounded-lg border border-[var(--lito-border)] px-3 py-2">
      <div className="font-body text-[11px] text-[var(--text-muted)]">{label}</div>
      <div className="flex items-center justify-between gap-3">
        <code className="font-mono text-xs break-all text-[var(--text-primary)]">{value}</code>
        <button type="button" aria-label={`Copy ${label}`} className="p-2 rounded-md hover:bg-[var(--cms-surface-3)] shrink-0"
          onClick={() => { void navigator.clipboard?.writeText(value); toast.show({ message: `${label} copied`, variant: 'success' }) }}>
          <Copy className="w-4 h-4 text-[var(--text-muted)]" />
        </button>
      </div>
    </div>
  )
}

export default function WebsiteConnectionPage() {
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState('Website')
  const [days, setDays] = useState('365')
  const [created, setCreated] = useState<CreatedSiteAccessToken | null>(null)

  const connQ = useQuery({ queryKey: ['site-connection', siteId], queryFn: () => siteConnectionService.getConnection(siteId!), enabled: !!siteId })
  const tokensQ = useQuery({ queryKey: ['site-tokens', siteId], queryFn: () => siteConnectionService.listTokens(siteId!), enabled: !!siteId })

  const create = useMutation({
    mutationFn: () => siteConnectionService.createToken(siteId!, { name: name.trim(), expires_in_days: Number(days) || undefined }),
    onSuccess: (t) => { setCreated(t); void qc.invalidateQueries({ queryKey: ['site-tokens', siteId] }) },
    onError: (e) => toast.show({ message: 'Could not generate token', description: getErrorMessage(e), variant: 'error' }),
  })
  const revoke = useMutation({
    mutationFn: (id: string) => siteConnectionService.revokeToken(siteId!, id),
    onSuccess: () => { toast.show({ message: 'Token revoked', variant: 'info' }); void qc.invalidateQueries({ queryKey: ['site-tokens', siteId] }) },
    onError: (e) => toast.show({ message: 'Could not revoke token', description: getErrorMessage(e), variant: 'error' }),
  })

  if (!siteId) return <div className="flex-1 px-6 py-8 font-body text-sm text-[var(--text-muted)]">Select or create a website first.</div>
  const conn = connQ.data
  const envSnippet = conn
    ? `NUXT_CLIENT_ID=${conn.client_id}\nNUXT_PUBLIC_API_BASE_URL=${conn.api_base_url ?? ''}\nNUXT_ACCESS_TOKEN=${created?.token ?? '<generate a token below>'}`
    : ''

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[var(--cms-main-bg)] px-6 py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <header>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)] m-0">Website connection</h1>
          <p className="font-body text-sm text-[var(--text-muted)] m-0 mt-1">Connect a website deployment to <strong>{conn?.site_name ?? 'this site'}</strong>. The client id picks the site; the access token authorizes it.</p>
        </header>

        <section className="cms-card p-5 space-y-3">
          <h2 className="font-display text-lg m-0">Client ID</h2>
          {connQ.isLoading ? <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>
            : connQ.isError ? <p className="font-body text-sm text-[var(--sev-crit-fg)]">Could not load. Only owners and admins can view this.</p>
            : conn && <CopyBox label="NUXT_CLIENT_ID" value={conn.client_id} />}
        </section>

        <section className="cms-card p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg m-0">Access tokens</h2>
            <p className="font-body text-xs text-[var(--text-muted)] m-0 mt-1">Keep tokens secret — they are server-side only. A token is shown once; if you lose it, generate a new one and revoke the old.</p>
          </div>

          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (name.trim()) create.mutate() }}>
            <label className="font-body text-xs flex flex-col gap-1">Name
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} aria-label="Token name" />
            </label>
            <label className="font-body text-xs flex flex-col gap-1">Expires in (days)
              <Input type="number" min={1} max={1095} value={days} onChange={(e) => setDays(e.target.value)} aria-label="Expires in days" />
            </label>
            <Button type="submit" skin="cms" leftIcon={<KeyRound className="w-4 h-4" />} disabled={create.isPending || !name.trim()}>Generate token</Button>
          </form>

          {created && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
              <p className="font-body text-sm font-semibold text-amber-800 m-0">Copy your token now — it will not be shown again.</p>
              <CopyBox label="NUXT_ACCESS_TOKEN" value={created.token} />
            </div>
          )}

          {conn && <CopyBox label="Website .env" value={envSnippet} />}

          {tokensQ.isLoading ? <p className="font-body text-sm text-[var(--text-muted)]">Loading tokens…</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className="font-body text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                    <th className="pb-2 pr-4 font-semibold">Name</th><th className="pb-2 pr-4 font-semibold">Token</th>
                    <th className="pb-2 pr-4 font-semibold">Created</th><th className="pb-2 pr-4 font-semibold">Expires</th>
                    <th className="pb-2 pr-4 font-semibold">Status</th><th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {(tokensQ.data ?? []).map((t) => (
                    <tr key={t.id} className="border-t border-[var(--lito-border)]">
                      <td className="py-2 pr-4 font-body text-sm">{t.name}</td>
                      <td className="py-2 pr-4 font-mono text-xs">{t.token_prefix}…</td>
                      <td className="py-2 pr-4 font-body text-sm whitespace-nowrap">{date(t.created_at)}</td>
                      <td className="py-2 pr-4 font-body text-sm whitespace-nowrap">{date(t.expires_at)}</td>
                      <td className="py-2 pr-4 font-body text-sm">{t.revoked_at ? 'Revoked' : 'Active'}</td>
                      <td className="py-2 text-right">
                        {!t.revoked_at && <button type="button" className="underline font-body text-sm" disabled={revoke.isPending}
                          onClick={() => { if (window.confirm(`Revoke "${t.name}"? Websites using it stop working.`)) revoke.mutate(t.id) }}>Revoke</button>}
                      </td>
                    </tr>
                  ))}
                  {!tokensQ.data?.length && <tr><td colSpan={6} className="py-3 font-body text-sm text-[var(--text-muted)]">No tokens yet.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
