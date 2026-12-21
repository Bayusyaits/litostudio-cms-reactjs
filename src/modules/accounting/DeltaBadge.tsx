// "+10% vs previous period" as a badge. `inverse` is for figures where a rise is bad (refunds, expenses).
import { ArrowDown, ArrowUp } from 'lucide-react'
import { Badge } from '@litostudio/ui-cms'
import { percentChange } from './accounting.format'

export function DeltaBadge({ now, before, inverse = false }: { now: number; before: number; inverse?: boolean }) {
  const pct = percentChange(now, before)
  if (pct === null) return <span className="font-body text-[11px] text-[var(--text-muted)]">No earlier period to compare</span>
  const good = inverse ? pct < 0 : pct > 0
  const Icon = pct < 0 ? ArrowDown : ArrowUp
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge variant={pct === 0 ? 'default' : good ? 'success' : 'danger'}>
        {pct !== 0 && <Icon size={10} className="mr-0.5" aria-hidden />}
        {pct > 0 ? '+' : ''}{pct}%
      </Badge>
      <span className="font-body text-[11px] text-[var(--text-muted)]">vs previous period</span>
    </span>
  )
}
