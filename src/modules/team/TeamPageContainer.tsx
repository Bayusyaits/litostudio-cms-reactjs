import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { teamService, type InvitePayload } from '@/services/team.service'
import { TeamPageView } from './TeamPageView'
import { getErrorMessage, useEntitlements, useToast } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'

// `page`/`search` used to be tracked here and threaded through to
// teamService.getMembers({ page, limit, search }) — but that call ignores
// them (its `_params` argument is never actually forwarded to the HTTP
// request; see team.service.ts), so the backend always returns every
// member regardless, `meta` was always passed as `undefined` below, and the
// pagination footer + search box were dead UI (typing in search filtered
// nothing; the page-number footer never rendered since meta was always
// undefined). Migrating to EnterpriseDataTable (skin="cms") replaces that
// with its own client-side searchKeys filter over the full member list,
// which actually works. Backend pagination is a separate, pre-existing gap
// — not addressed here.
export default function TeamPageContainer() {
  const qc = useQueryClient()
  const [inviteError, setInviteError] = useState<string | null>(null)

  // BUG FIX (QA-AUDIT-2026-08-05.md finding 2.1): the member-actions menu
  // (change role / remove member) used to render for ANY logged-in user
  // regardless of their own role, but the backend requires role 'owner' for
  // both actions (see apps/backend organization.routes.ts) — a non-owner
  // clicking "Remove member" got a 403 that (before the MutationCache fix
  // in lib/queryClient.ts) surfaced with zero feedback at all. Hiding the
  // menu for non-owners prevents the doomed request from ever being sent;
  // the global error toast now also covers the case where role changes
  // mid-session and a stale client still shows the menu.
  const { user } = useAuthStore()
  const currentUserIsOwner = user?.org_role === 'owner'
  const canEditStaffNumber = user?.org_role === 'owner' || user?.org_role === 'admin'
  const toast = useToast()

  const { data, isLoading } = useQuery({
    queryKey: ['team'],
    queryFn: () => teamService.getMembers(),
    staleTime: 2 * 60 * 1000,
  })

  const { data: inviteTeam } = useEntitlements((e) => e.invite_team)

  const inviteMutation = useMutation({
    mutationFn: (payload: InvitePayload) => teamService.invite(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['team'] })
      setInviteError(null)
    },
    onError: (err) => setInviteError(getErrorMessage(err)),
  })

  const roleChangeMutation = useMutation({
    mutationFn: ({ id, role }: { id: string; role: InvitePayload['role'] }) =>
      teamService.updateRole(id, role),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['team'] }),
  })

  const staffNumberMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) => teamService.setStaffNumber(id, value),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['team'] }); toast.show({ message: 'Staff ID number saved', variant: 'success' }) },
    // The box keeps what was typed, so it can be corrected (a number another member has is refused).
    onError: (err) => toast.show({ message: getErrorMessage(err), variant: 'error' }),
  })

  const removeMutation = useMutation({
    mutationFn: (id: string) => teamService.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['team'] }),
  })

  return (
    <TeamPageView
      members={data?.data ?? []}
      isLoading={isLoading}
      onInvite={(payload) => inviteMutation.mutate(payload)}
      inviting={inviteMutation.isPending}
      inviteError={inviteError}
      onChangeRole={(id, role) => roleChangeMutation.mutate({ id, role })}
      onRemove={(id) => removeMutation.mutate(id)}
      currentUserIsOwner={currentUserIsOwner}
      canInvite={inviteTeam ?? true}
      canEditStaffNumber={canEditStaffNumber}
      onSaveStaffNumber={(id, value) => staffNumberMutation.mutate({ id, value })}
    />
  )
}
