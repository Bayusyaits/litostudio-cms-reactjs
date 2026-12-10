import type { PlanPaymentStatus } from '@litostudio/ui-cms'

export const STATUS: Record<PlanPaymentStatus, { label: string; cls: string }> = {
  paid: { label: 'Paid', cls: 'text-[var(--s-pub-fg)] bg-[var(--s-pub-bg)]' },
  pending: { label: 'Awaiting payment', cls: 'text-[var(--sev-med-fg)] bg-[var(--sev-med-bg)]' },
  awaiting_verification: { label: 'Verifying transfer', cls: 'text-[var(--s-sched-fg)] bg-[var(--s-sched-bg)]' },
  expired: { label: 'Expired', cls: 'text-[var(--s-arch-fg)] bg-[var(--s-arch-bg)]' },
  cancelled: { label: 'Cancelled', cls: 'text-[var(--s-arch-fg)] bg-[var(--s-arch-bg)]' },
  failed: { label: 'Failed', cls: 'text-[var(--sev-crit-fg)] bg-[var(--sev-crit-bg)]' },
  rejected: { label: 'Rejected', cls: 'text-[var(--sev-crit-fg)] bg-[var(--sev-crit-bg)]' },
}
