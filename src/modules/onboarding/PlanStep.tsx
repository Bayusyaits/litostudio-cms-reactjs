/**
 * PlanStep — first onboarding step: choose a plan BEFORE the organization exists.
 *
 * Everything shown comes from GET /cms/billing/plans (plans + plan_addons + addons),
 * i.e. exactly what the backend enforces — no hardcoded feature lists.
 * Rule: entitlements follow payment. Free starts immediately; a paid plan is recorded
 * and (when billing is live) paid via checkout; until then the org runs on Free.
 */
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { orgService, Button, getErrorMessage, type PlanOption } from '@litostudio/ui-cms'
import { PlanComparison } from '@/modules/settings/billing/PlanDetails'
import { forgetSignupPlan, signupPlan } from '@/modules/auth/signupPlan'

export function PlanStep({ selected, onSelect }: {
  selected: PlanOption | null
  /** Picking a plan also moves to the next step. */
  onSelect: (plan: PlanOption) => void
}) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['billing', 'plans'],
    queryFn: orgService.getPlans,
    staleTime: 5 * 60 * 1000,
  })

  // The plan chosen on the marketing site is selected once; coming back to this step shows the full list.
  useEffect(() => {
    const wanted = signupPlan()
    if (!wanted || !data) return
    forgetSignupPlan()
    const plan = data.find((p) => p.key === wanted)
    // Enterprise is arranged with sales, so it stays on this step with its "contact sales" action.
    if (plan && plan.action !== 'contact_sales') onSelect(plan)
  }, [data, onSelect])

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Choose your plan</h2>
        <p className="font-body text-sm text-[var(--text-muted)]">
          Click Select to continue. Every workspace starts on Free: paid plans are paid at the last step, and Enterprise waits for confirmation from our sales team.
        </p>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-10 text-[var(--text-muted)]" role="status">
          <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading plans…
        </div>
      )}

      {error && (
        <div className="px-3 py-3 rounded-lg bg-red-50 border border-red-200 space-y-2" role="alert">
          <p className="text-xs text-red-600 font-body">{getErrorMessage(error)}</p>
          <Button skin="cms" variant="secondary" onClick={() => refetch()}>Try again</Button>
        </div>
      )}

      <PlanComparison currentPlan={selected?.key ?? ''} onSelect={onSelect} />
    </div>
  )
}
