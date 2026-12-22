export const humanize = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '')

/** Who has to move next, in words the owner understands. */
export function waitingOn(t: { status: string; last_reply_by: 'requester' | 'agent' | null }, channel: 'storefront' | 'platform'): string {
  if (t.status === 'closed') return 'Closed'
  if (t.status === 'resolved') return 'Resolved'
  const youAreStaff = channel === 'storefront'
  if (t.status === 'pending') return youAreStaff ? 'Waiting for customer' : 'Waiting for you'
  return youAreStaff ? 'Needs your reply' : 'Waiting for Lito Studio'
}
