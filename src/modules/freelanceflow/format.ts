export const money = (amount: number, currency = 'IDR') =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount)

export const label = (s: string) => s.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')

/** Sum in whole cents, like the server. Display only: the server computes the real total. */
export const sumMilestones = (rows: { amount: number }[]) => rows.reduce((t, r) => t + Math.round((Number(r.amount) || 0) * 100), 0) / 100

/** The link a customer opens: on the shop's own website, never on the CMS host. Null until the site has a domain. */
export const customerUrl = (domain: string | null | undefined, path: string) => (domain ? `https://${domain}${path}` : null)
