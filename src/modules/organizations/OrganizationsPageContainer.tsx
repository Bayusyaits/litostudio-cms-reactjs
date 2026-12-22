// apps/cms/src/modules/organizations/OrganizationsPageContainer.tsx
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/auth.store'
import { orgService, useOrgStore, useWebsiteStore, useToast, getErrorMessage, useEntitlements } from '@litostudio/ui-cms'
import type { Organization } from '@litostudio/ui-cms'
import { OrganizationsPageView } from './OrganizationsPageView'
import { OrgFormModal } from './OrgFormModal'

export default function OrganizationsPageContainer() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { org: activeOrg, setOrg } = useOrgStore()
  const { setActiveSite, clearSites } = useWebsiteStore()
  const { user, setUser } = useAuthStore()
  const toast = useToast()

  const [modalOrg, setModalOrg] = useState<Organization | null | undefined>(undefined)
  // undefined = closed, null = create mode, Organization = edit mode

  // Fetch orgs — wraps the single-org endpoint into an array
  const { data: orgsData, isLoading } = useQuery({
    queryKey: ['orgs'],
    queryFn: orgService.getOrgs,
    staleTime: 60_000,
  })

  const orgs: Organization[] = orgsData?.data ?? []

  // 2026-08-26: this page only ever renders the single org the session's
  // JWT is currently scoped to (getOrgs() wraps the single-org endpoint
  // into an array of at most 1 — see the query above), so user.org_role
  // always applies to every row shown here. Mirrors the backend's own
  // gates exactly: PATCH /organizations/:id requires 'admin', DELETE
  // requires 'owner' (organization.routes.ts).
  const canEdit = user?.org_role === 'owner'
  const canDelete = user?.org_role === 'owner'

  const { data: allowance } = useEntitlements((e) => e.organizations)

  // ── Create ───────────────────────────────────────────────────────────────
  const createMutation = useMutation({
    mutationFn: (payload: { name: string; slug?: string }) =>
      orgService.createOrg({ ...payload, additional: orgs.length > 0 }),
    onSuccess: (newOrg) => {
      if (!newOrg) return
      qc.invalidateQueries({ queryKey: ['orgs'] })
      qc.invalidateQueries({ queryKey: ['entitlements'] })

      // Track whether this is the user's first org (for post-create redirect)
      const isFirstOrg = !activeOrg

      // Auto-select the newly created org
      setOrg(newOrg)
      clearSites()
      // Update user's org context in auth store
      if (user) setUser({ ...user, org_id: newOrg.id, org_role: 'owner' })

      // Reload sites for the new org then auto-select the first one
      orgService.getSitesByOrg(newOrg.id).then(res => {
        const sites = res.data ?? []
        if (sites.length > 0) setActiveSite(sites[0]!)
      })

      setModalOrg(undefined)

      // First-time org creation: redirect to dashboard so the user can start
      // managing content. Subsequent org additions stay on /organizations.
      if (isFirstOrg) {
        navigate('/dashboard', { replace: true })
      }
    },
  })

  // ── Update ───────────────────────────────────────────────────────────────
  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { name: string; slug: string } }) =>
      orgService.updateOrgById(id, payload),
    onSuccess: (updated) => {
      if (!updated) return
      qc.invalidateQueries({ queryKey: ['orgs'] })
      // Keep activeOrg in sync
      if (activeOrg?.id === updated.id) setOrg(updated)
      setModalOrg(undefined)
    },
  })

  // ── Delete ───────────────────────────────────────────────────────────────
  // Bug hunt fix (2026-07-16): no onError — and OrganizationsPageView's
  // click-twice-to-confirm button resets its local "confirming" state right
  // after firing this (unawaited) mutate() call, regardless of outcome. Of
  // every silent-failure instance found this session (orders, promotions,
  // shipping, domains), this is the most severe: it's the org-deletion
  // action, and a failure previously looked identical to success — the
  // confirm button just reset with the org still sitting in the list, no
  // explanation why. Toast + re-invalidate, same pattern as the rest.
  const deleteMutation = useMutation({
    mutationFn: (id: string) => orgService.deleteOrg(id),
    onSuccess: (_v, id) => {
      qc.invalidateQueries({ queryKey: ['orgs'] })
      qc.invalidateQueries({ queryKey: ['entitlements'] })
      if (activeOrg?.id === id) {
        setOrg(null)
        clearSites()
      }
    },
    onError: (err) => {
      toast.show({ message: 'Could not delete organization', description: getErrorMessage(err), variant: 'error' })
      qc.invalidateQueries({ queryKey: ['orgs'] })
    },
  })

  // ── Handlers ─────────────────────────────────────────────────────────────
  async function handleSave(payload: { name: string; slug?: string }) {
    if (modalOrg) {
      await updateMutation.mutateAsync({ id: modalOrg.id, payload: { name: payload.name, slug: payload.slug ?? modalOrg.slug } })
    } else {
      await createMutation.mutateAsync(payload)
    }
  }

  function handleSelect(org: Organization) {
    setOrg(org)
    clearSites()
    orgService.getSitesByOrg(org.id).then(res => {
      const sites = res.data ?? []
      if (sites.length > 0) setActiveSite(sites[0]!)
    })
  }

  return (
    <>
      <OrganizationsPageView
        orgs={orgs}
        isLoading={isLoading}
        activeOrgId={activeOrg?.id ?? null}
        onSelect={handleSelect}
        onCreate={() => setModalOrg(null)}
        onEdit={(org) => setModalOrg(org)}
        onDelete={(org) => deleteMutation.mutate(org.id)}
        canEdit={canEdit}
        canDelete={canDelete}
        createBlocked={allowance && orgs.length > 0 && allowance.owned >= allowance.max ? `Your plan allows ${allowance.max} organization${allowance.max === 1 ? '' : 's'}.` : null}
      />

      {modalOrg !== undefined && (
        <OrgFormModal
          org={modalOrg}
          onSave={handleSave}
          onClose={() => setModalOrg(undefined)}
        />
      )}
    </>
  )
}
