import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EnterpriseDataTable, Select, TourLauncher, deployTour, formatDateTime, getErrorMessage, http, useListQueryState, useToast } from '@litostudio/ui-cms'
import type { EDTColumn } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'
import { useOrgStore } from '@litostudio/ui-cms'
import { useWebsiteStore } from '@litostudio/ui-cms'
import { RepublishPagesModal } from '@/modules/themes/RepublishPagesModal'
import { RefreshCw, Rocket } from 'lucide-react'

// Field names/status values below match the REAL `deployments` table
// (migrations/*.sql, DB.sql) and apps/backend/src/modules/deployments —
// verified 2026-07-16 while adding the Deploy button below. Previously this
// interface listed fields that don't exist in the schema at all
// (commit_hash, deployed_by, completed_at, error_message, version, and a
// status value 'in_progress'/'rolled_back' the real CHECK constraint never
// allowed) — dead code that never matched what the API actually returns.
interface Deployment {
  id: string
  site_id: string
  status: 'pending' | 'building' | 'success' | 'failed' | 'cancelled' | 'blocked'
  environment: string
  deploy_url: string | null
  git_commit: string | null
  triggered_by: string | null
  provider: string
  started_at: string | null
  finished_at: string | null
  created_at: string
  // 2026-08-07 — already returned by the backend (GET /cms/deployments
  // selects '*') but never read here until now; only populated for
  // status='failed' (see vercelDeployment.service.ts's catch path and the
  // new vercelWebhook.service.ts's deployment.error handling).
  build_log: string | null
  sites?: { id: string; name: string; domain: string }
  // Index signature — lets this satisfy EnterpriseDataTable's
  // `T extends Record<string, unknown>` generic constraint (an `interface`
  // without one isn't structurally assignable to a Record type, even though
  // every declared property already is). Same convention as
  // apps/cms-superadmin/src/types/api.types.ts's SAOrganization/SAUser.
  [key: string]: unknown
}

const STATUS_STYLE: Record<string, string> = {
  success:  'text-[var(--s-pub-fg)] bg-[var(--s-pub-bg)]',
  building: 'text-[var(--s-sched-fg)] bg-[var(--s-sched-bg)]',
  pending:  'text-[var(--s-draft-fg)] bg-[var(--s-draft-bg)]',
  failed:   'text-[var(--cms-danger)] bg-[var(--cms-danger-bg)]',
  cancelled: 'bg-[var(--cms-surface-3,rgba(0,0,0,0.04))] text-[var(--text-muted)]',
  blocked:  'bg-[var(--cms-surface-3,rgba(0,0,0,0.04))] text-[var(--text-muted)]',
}

interface DeployStatus {
  allowed: boolean
  next_allowed_at: string | null
  cooldown_minutes: number
  plan_name: string
  interval_label: string
}

function deployRule({ plan_name, interval_label }: DeployStatus) {
  return `Your ${plan_name} plan can deploy once every ${interval_label}.`
}

function formatDate(d: string | null) {
  if (!d) return '—'
  return formatDateTime(d)
}

const deploymentColumns: EDTColumn<Deployment>[] = [
  {
    key: 'site',
    label: 'Site',
    render: (dep) => <span className="text-[var(--text-primary)]">{dep.sites?.name ?? dep.site_id.slice(0, 8)}</span>,
  },
  {
    key: 'status',
    label: 'Status',
    render: (dep) => (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[dep.status] ?? ''}`}>
        {dep.status.replace('_', ' ')}
      </span>
    ),
  },
  {
    key: 'environment',
    label: 'Environment',
    render: (dep) => <span className="text-[var(--text-muted)]">{dep.environment ?? '—'}</span>,
  },
  {
    key: 'git_commit',
    label: 'Commit',
    render: (dep) => (
      <span className="font-mono text-xs text-[var(--text-muted)]">
        {dep.git_commit ? dep.git_commit.slice(0, 8) : '—'}
      </span>
    ),
  },
  {
    key: 'started_at',
    label: 'Started',
    sortable: true,
    render: (dep) => <span className="text-[var(--text-muted)] text-xs">{formatDate(dep.started_at)}</span>,
  },
  {
    key: 'finished_at',
    label: 'Finished',
    render: (dep) => <span className="text-[var(--text-muted)] text-xs">{formatDate(dep.finished_at)}</span>,
  },
  {
    key: 'deploy_url',
    label: 'URL',
    render: (dep) => dep.deploy_url
      ? <a href={dep.deploy_url} target="_blank" rel="noreferrer" className="text-[var(--lito-gold)] text-xs hover:underline">View</a>
      : <span className="text-[var(--text-muted)] text-xs">—</span>,
  },
  {
    key: 'build_log',
    label: 'Reason',
    // Only ever populated for status='failed' — full text in the title
    // tooltip (can be long, e.g. a Vercel dashboard inspect link), truncated
    // in the cell itself so it doesn't blow out the table layout.
    render: (dep) => dep.build_log
      ? (
          <span
            className="text-[var(--cms-danger)] text-xs truncate block max-w-[220px]"
            title={dep.build_log}
          >
            {dep.build_log}
          </span>
        )
      : <span className="text-[var(--text-muted)] text-xs">—</span>,
  },
]

export default function DeploymentsPageContainer() {
  const { org } = useOrgStore()
  const { activeSite } = useWebsiteStore()
  const [siteFilter, setSiteFilter] = useState(activeSite?.id ?? '')
  const queryState = useListQueryState({ defaultLimit: 20, filterKeys: ['status'] })
  const statusFilter = queryState.filters.status ?? ''
  const setStatusFilter = (v: string) => queryState.setFilter('status', v || undefined)
  const limit = queryState.limit
  const [showRepublish, setShowRepublish] = useState(false)
  const queryClient = useQueryClient()
  const toast = useToast()

  const deployStatusKey = ['deploy-status', org?.id, activeSite?.id]
  const deployStatus = useQuery({
    queryKey: deployStatusKey,
    queryFn: () => http.get<ApiResponse<DeployStatus>>(`/api/v1/cms/sites/${activeSite!.id}/deploy-status`),
    enabled: !!activeSite,
    // Re-checks while waiting so the button comes back on its own.
    refetchInterval: (q) => (q.state.data?.data?.allowed === false ? 60_000 : false),
  }).data?.data
  const waiting = deployStatus?.allowed === false

  const query = useQuery({
    queryKey: ['deployments', org?.id, siteFilter, statusFilter, queryState.page],
    queryFn: () => {
      const qs = new URLSearchParams({ limit: String(limit), offset: String(queryState.offset) })
      if (siteFilter) qs.set('site_id', siteFilter)
      if (statusFilter) qs.set('status', statusFilter)
      return http.get<ApiResponse<Deployment[]> & { total?: number }>(
        `/api/v1/cms/deployments?${qs.toString()}`,
      )
    },
    enabled: !!org?.id,
  })

  // 2026-07-16: fires the site's Vercel Deploy Hook via the backend
  // (apps/backend sites.routes.ts POST /:siteId/deploy — shares its core
  // logic with cms-superadmin's Rebuild button, not a duplicate). Requires
  // the site to have vercel_deploy_hook_url configured first — the backend
  // returns a clear 503 message if it isn't, surfaced below as-is.
  const deployMutation = useMutation({
    mutationFn: () => {
      if (!activeSite) throw new Error('No active site selected')
      return http.post<ApiResponse<Deployment>>(`/api/v1/cms/sites/${activeSite.id}/deploy`, {})
    },
    onSuccess: () => {
      toast.show({ message: 'Deploy started', description: deployStatus && deployRule(deployStatus), variant: 'success' })
      void queryClient.invalidateQueries({ queryKey: ['deployments'] })
    },
    onError: (err: unknown) => {
      toast.show({ message: 'Deploy not started', description: getErrorMessage(err), variant: 'error' })
    },
    // Prefix only: the publish buttons keep their own ['deploy-status', …] entry.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['deploy-status'] }),
  })

  const deployments = query.data?.data ?? []
  const total = (query.data as { total?: number })?.total ?? 0

  return (
    <>
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">Deployments</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">Deployment history for your sites.</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 mt-1">
          {activeSite && (
            <>
              <button
                type="button"
                data-tour="cms-deploy-now"
                onClick={() => deployMutation.mutate()}
                disabled={deployMutation.isPending || waiting}
                title="Triggers a new build via this site's Vercel Deploy Hook"
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--lito-gold)] bg-[var(--lito-gold)] font-body text-[12px] text-[var(--cms-bg,#fff)] cursor-pointer hover:opacity-90 transition-opacity duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Rocket size={13} />
                {deployMutation.isPending ? 'Deploying…' : 'Deploy Now'}
              </button>
              <button
                type="button"
                data-tour="cms-deploy-republish"
                onClick={() => setShowRepublish(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--lito-border)] bg-transparent font-body text-[12px] text-[var(--text-muted)] cursor-pointer hover:border-[var(--lito-gold)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <RefreshCw size={13} />
                Republish All Pages
              </button>
            </>
          )}
          <TourLauncher skin="cms" config={deployTour} />
        </div>
      </div>

      {deployStatus && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-lg text-sm ${waiting ? 'text-[var(--s-sched-fg)] bg-[var(--s-sched-bg)]' : 'text-[var(--text-muted)] bg-[var(--cms-card-bg)] border border-[var(--lito-border)]'}`}
        >
          {deployRule(deployStatus)}{' '}
          {waiting ? `You can deploy again on ${formatDate(deployStatus.next_allowed_at)}.` : 'You can deploy now.'}
        </div>
      )}

      {/* Filters */}
      <div data-tour="cms-deploy-filters" className="flex gap-3 flex-wrap">
        <Select
          value={siteFilter}
          onChange={(v) => { setSiteFilter(v); queryState.setPage(1) }}
          options={[
            { value: '', label: 'All sites' },
            ...(activeSite ? [{ value: activeSite.id, label: activeSite.name ?? activeSite.id }] : []),
          ]}
        />
        <Select
          value={statusFilter}
          onChange={(v) => setStatusFilter(v)}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'success', label: 'Success' },
            { value: 'in_progress', label: 'In Progress' },
            { value: 'pending', label: 'Pending' },
            { value: 'failed', label: 'Failed' },
            { value: 'rolled_back', label: 'Rolled Back' },
          ]}
        />
      </div>

      {/* Table */}
      <div className="bg-[var(--cms-card-bg)] border border-[var(--lito-border)] rounded-[8px] overflow-hidden">
        <EnterpriseDataTable<Deployment>
          skin="cms"
          columns={deploymentColumns}
          data={deployments}
          loading={query.isLoading}
          server={{
            total,
            limit,
            offset: queryState.offset,
            onPageChange: (offset) => queryState.setPage(Math.floor(offset / limit) + 1),
          }}
          emptyTitle="No deployments found"
        />
      </div>
    </div>

    {showRepublish && activeSite && (
      <RepublishPagesModal
        siteId={activeSite.id}
        templateName={
          (activeSite.settings as Record<string, unknown> | null)?.['template_slug'] as string
          ?? activeSite.template_slug
          ?? 'Current Template'
        }
        onClose={() => { setShowRepublish(false); query.refetch() }}
      />
    )}
    </>
  )
}
