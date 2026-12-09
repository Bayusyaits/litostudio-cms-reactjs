import { planPaymentService } from '@litostudio/ui-cms'

/**
 * Where onboarding ends. A paid plan that isn't active yet sends the owner to the payment step
 * (always the LAST step); free workspaces are already active and go straight to the dashboard.
 * Any lookup failure falls back to the dashboard — the workspace is usable on Free either way.
 */
export async function resolveAfterOnboarding(): Promise<string> {
  try {
    const s = await planPaymentService.getState()
    return s.requires_payment ? '/onboarding/payment' : '/dashboard'
  } catch {
    return '/dashboard'
  }
}
