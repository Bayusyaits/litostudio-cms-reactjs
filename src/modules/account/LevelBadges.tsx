// Every badge this person holds: seller level of the store, shopper level, affiliate levels and store points tiers.
import { useQuery } from '@tanstack/react-query'
import { AccountSection } from '@litostudio/ui-cms'
import { levelsService } from '@/services/levels.service'

export function LevelBadges() {
  const { data } = useQuery({ queryKey: ['level-badges'], queryFn: levelsService.badges, staleTime: 10 * 60_000 })
  if (!data?.length) return null
  return (
    <AccountSection title="Badges" description="Levels you hold as a seller, shopper and affiliate">
      <ul className="list-none m-0 p-0 flex flex-wrap gap-2">
        {data.map((b) => (
          <li key={`${b.kind}:${b.title}:${b.label}`} className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--lito-border)] font-body text-xs">
            <span className="px-2 py-0.5 rounded-full bg-[var(--lito-gold-deep)] text-white font-semibold">{b.label}</span>
            <span className="text-[var(--text-muted)]">{b.title}</span>
          </li>
        ))}
      </ul>
    </AccountSection>
  )
}
