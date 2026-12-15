// The plan picked on the marketing site (…/register?plan=core). Kept until onboarding uses it, so it survives
// email verification and the Google redirect.
const KEY = 'lito_signup_plan'

export function rememberSignupPlan(plan: string | null | undefined): void {
  if (!plan || !/^[a-z-]{1,30}$/.test(plan)) return
  try { localStorage.setItem(KEY, plan) } catch { /* storage unavailable: the user picks in onboarding */ }
}

export function signupPlan(): string | null {
  try { return localStorage.getItem(KEY) } catch { return null }
}

export function forgetSignupPlan(): void {
  try { localStorage.removeItem(KEY) } catch { /* nothing stored */ }
}
