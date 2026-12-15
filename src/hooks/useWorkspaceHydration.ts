/**
 * useWorkspaceHydration
 *
 * Auto-populates org and activeSite stores from the API when:
 *   - user.org_id is set (org membership exists in DB) but org store is null
 *   - org is set but activeSite store is null (picks first active/published site)
 *
 * This hook MUST be called near the top of DashboardLayout (inside the auth
 * gate, after _hasHydrated is true) so every protected page benefits.
 *
 * Returns isHydrating = true while any in-flight fetch is pending.
 */

import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth.store'
import { useOrgStore, useWebsiteStore, orgService } from '@litostudio/ui-cms'
import type { OrgRole } from '@litostudio/ui-cms'

const WORKSPACE_OWNER_KEY = 'cms-workspace-owner'

export function useWorkspaceHydration(): { isHydrating: boolean } {
  const qc = useQueryClient()

  const { user, setUser } = useAuthStore()
  const { org, setOrg, clearOrg } = useOrgStore()
  const { activeSite, setActiveSite, clearSites } = useWebsiteStore()

  // Bug fix (2026-07): lazily seed isHydrating from the CURRENT store values
  // instead of always starting `false`. Right after login/OAuth (or any
  // fresh mount where user.org_id is already set but the org store hasn't
  // been fetched yet), the very first render of this hook — and of
  // DashboardLayout, which computes wsState from isHydrating on that same
  // render — happens BEFORE the effect below has a chance to run and flip
  // isHydrating to true. DashboardLayout's getWorkspaceState() then sees
  // org_id set + org null + isHydrating still false, which it (correctly,
  // for the case where hydration already ran and failed) reads as "no org"
  // → redirects to /onboarding. That redirect replaces history, clobbering
  // whatever `returnTo` destination LoginPage/OAuthCallbackPage had just
  // navigated to. Seeding isHydrating from a lazy initializer means the
  // very first render already reports "loading" instead of "onboarding"
  // whenever hydration is actually about to happen, closing the race.
  const [isHydrating, setIsHydrating] = useState(() => !!(user?.org_id && !org))
  // Onboarding must be shown only once the SERVER confirmed this user has no
  // organization. A fresh login (or OAuth) can hand us a user without org_id
  // before /organizations/mine answered; without this the layout redirected
  // returning users to /onboarding while the adoption fetch was still in flight.
  const [membershipCheckedFor, setMembershipCheckedFor] = useState<string | null>(null)

  // ── Stale-workspace guard ──────────────────────────────────────────────────
  // org/site are persisted in localStorage, so a different account signing in on
  // the same browser used to inherit the previous account's workspace (seed
  // "Lito Studio / mock.litostudio.id" showing for brand-new users). Remember
  // which user the persisted workspace belongs to and wipe it on any mismatch.
  // (user.org_id is NOT compared with org.id: the workspace switcher changes org
  // without touching user.org_id.)
  useEffect(() => {
    if (!user) return
    const owner = localStorage.getItem(WORKSPACE_OWNER_KEY)
    const foreign = owner !== user.id && (!!org || !!activeSite)
    const orphan  = !user.org_id && (!!org || !!activeSite)          // account has no organization at all
    const mismatchedSite = !!org && !!activeSite && activeSite.organization_id !== org.id
    if (foreign || orphan) {
      clearOrg()
      clearSites()
      // Cancel in-flight requests first so a pending fetch can never hang after the cache is dropped.
      void qc.cancelQueries().then(() => qc.clear())
    } else if (mismatchedSite) {
      setActiveSite(null)
    }
    if (owner !== user.id) localStorage.setItem(WORKSPACE_OWNER_KEY, user.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.org_id, org?.id, activeSite?.id])

  // ── Adopt own organization ─────────────────────────────────────────────────
  // The persisted login can predate the organization (created via onboarding, or
  // the login resolved a different/deleted org), so user.org_id is empty and the
  // dashboard says "No organization yet" although the switcher lists the user's
  // org. Ask the server which orgs this user belongs to (membership-scoped) and
  // adopt the first one: sets org_id/org_role on the user and the org in the store.
  useEffect(() => {
    if (!user?.id || (user.org_id && org)) return
    let cancelled = false
    qc.fetchQuery({ queryKey: ['orgs', 'mine', user.id], queryFn: orgService.getOrgs, staleTime: 60_000 })
      .then((res) => {
        if (cancelled) return
        const mine = res?.data ?? []
        const found = mine.find((o) => o.id === user.org_id) ?? mine[0]
        if (!found) { setMembershipCheckedFor(user.id); return }
        const target = found as typeof found & { org_role?: OrgRole }
        if (user.org_id !== target.id || user.org_role !== target.org_role) {
          setUser({ ...user, org_id: target.id, org_role: target.org_role ?? user.org_role })
        }
        if (!org || org.id !== target.id) setOrg(target)
        setMembershipCheckedFor(user.id)
      })
      .catch(() => { if (!cancelled) setMembershipCheckedFor(user.id) /* offline/403 — keep current state */ })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.org_id, org?.id])

  // ── Membership reconcile ───────────────────────────────────────────────────
  // The workspace must always be one of THIS user's memberships
  // (organization_members.user_id = user.id). If the persisted org is not in the
  // server's list for the signed-in user, drop it and fall back to their first org.
  useEffect(() => {
    if (!user?.id || !user.org_id || !org) return
    let cancelled = false
    qc.fetchQuery({ queryKey: ['orgs', 'mine', user.id], queryFn: orgService.getOrgs, staleTime: 60_000 })
      .then((res) => {
        if (cancelled) return
        const mine = res?.data ?? []
        const selected = mine.find((o) => o.id === org.id) as ((typeof mine)[number] & { org_role?: OrgRole }) | undefined
        if (selected) {
          // The switcher only changes the workspace; the role and org id must follow it.
          const role = selected.org_role ?? user.org_role
          if (user.org_id !== selected.id || user.org_role !== role) setUser({ ...user, org_id: selected.id, org_role: role })
          return
        }
        clearSites()
        if (mine[0]) setOrg(mine[0])
        else clearOrg()
      })
      .catch(() => { /* offline/403 — keep current state; guards above still apply */ })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.org_id, org?.id])

  // ── Refresh the persisted active site ──────────────────────────────────────
  // The active site lives in localStorage, so its domain/name can be stale (e.g. a domain added in the Domains
  // module or at onboarding, or a rename elsewhere). Re-read the org's sites once per workspace and adopt fresh values.
  useEffect(() => {
    if (!org?.id || !activeSite?.id) return
    let cancelled = false
    qc.fetchQuery({ queryKey: ['sites', org.id], queryFn: () => orgService.getSitesByOrg(org.id), staleTime: 60_000 })
      .then((res) => {
        if (cancelled) return
        const fresh = res?.data?.find((s) => s.id === activeSite.id)
        if (fresh && (fresh.domain !== activeSite.domain || fresh.display_domain !== activeSite.display_domain || fresh.name !== activeSite.name)) setActiveSite(fresh)
      })
      .catch(() => { /* keep persisted copy */ })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org?.id, activeSite?.id])

  // ── Hydrate org → site ─────────────────────────────────────────────────────
  // Only the LATEST run may touch state, and every run ends by clearing
  // `isHydrating` (including the no-op case). The old `cancelled` flag skipped the
  // reset whenever deps changed mid-flight (e.g. the guards above swapping the
  // org), which left isHydrating=true forever → DashboardLayout's full-page
  // skeleton never went away. A watchdog guarantees it can't stay stuck.
  const runRef = useRef(0)

  useEffect(() => {
    const run = ++runRef.current
    const isCurrent = () => runRef.current === run

    async function hydrate() {
      if (!user) { if (isCurrent()) setIsHydrating(false); return }

      // Step 1: user has an org_id but the org store is empty → fetch it.
      if (user.org_id && !org) {
        setIsHydrating(true)
        try {
          const fetched = await qc.fetchQuery({
            queryKey: ['org', 'current', user.id],
            queryFn: orgService.getOrg,
            staleTime: 5 * 60 * 1000,
          })
          if (isCurrent() && fetched) setOrg(fetched)
        } catch {
          // getOrg failed (e.g. org deleted): leave org null → DashboardLayout routes to onboarding.
        } finally {
          if (isCurrent()) setIsHydrating(false)
        }
        return
      }

      // Step 2: org known but no active site → pick this org's first active site.
      if (org && !activeSite) {
        setIsHydrating(true)
        try {
          const response = await qc.fetchQuery({
            queryKey: ['sites', org.id],
            queryFn: () => orgService.getSitesByOrg(org.id),
            staleTime: 2 * 60 * 1000,
          })
          if (isCurrent()) {
            const sites = response?.data ?? []
            const preferred = sites.find(s => s.status === 'active' || s.status === 'published') ?? sites[0]
            if (preferred) setActiveSite(preferred)
          }
        } catch {
          // activeSite stays null → "no-site" state with the banner (never a blank skeleton).
        } finally {
          if (isCurrent()) setIsHydrating(false)
        }
        return
      }

      // Nothing to hydrate.
      if (isCurrent()) setIsHydrating(false)
    }

    void hydrate()
    const watchdog = setTimeout(() => { if (isCurrent()) setIsHydrating(false) }, 10_000)
    return () => clearTimeout(watchdog)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.org_id, org?.id, activeSite?.id])

  const awaitingMembership = !!user?.id && !org && membershipCheckedFor !== user.id
  return { isHydrating: isHydrating || awaitingMembership }
}
