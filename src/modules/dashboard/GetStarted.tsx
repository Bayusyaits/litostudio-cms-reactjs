import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FileText, Rocket, ShoppingBag, Newspaper, Percent, Megaphone, BookOpen, Image, Film } from 'lucide-react'
import { TourLauncher, useOrgStore, useWebsiteStore, type TourConfig } from '@litostudio/ui-cms'
import { useMenuTree } from '@/hooks/useMenuTree'
import { startFeatures } from './startFeatures'

const ICONS: Record<string, React.ElementType> = {
  page: FileText, products: ShoppingBag, blog: Newspaper, promotions: Percent, campaigns: Megaphone,
  stories: BookOpen, gallery: Image, media: Film, publish: Rocket,
}

/** A workspace this young has just been through onboarding: the tour opens by itself. */
const NEW_WORKSPACE_MS = 14 * 24 * 60 * 60 * 1000

export function GetStarted() {
  const navigate = useNavigate()
  const { org } = useOrgStore()
  const { activeSite } = useWebsiteStore()
  const tree = useMenuTree(activeSite?.id).data
  const features = useMemo(() => (tree ? startFeatures(tree) : []), [tree])

  const tour = useMemo<TourConfig>(() => ({
    // Per workspace and set of modules, so an upgrade shows what it unlocked.
    id: `cms-welcome-${org?.id}-${features.map((f) => f.key).join('.')}`,
    steps: features.map((f, index) => ({
      element: `[data-tour="start-${f.key}"]`,
      title: f.title,
      description: f.desc,
      tier: index === 0 ? 'dominant' : 'priority',
      side: 'bottom',
      action: { label: f.action, run: () => navigate(f.to) },
    })),
  }), [org?.id, features, navigate])

  if (features.length === 0) return null
  const isNew = !!org?.created_at && Date.now() - Date.parse(org.created_at) < NEW_WORKSPACE_MS

  return (
    <section className="mb-7" aria-labelledby="get-started">
      <div className="flex items-center gap-1 mb-3">
        <h2 id="get-started" className="font-body text-[11px] font-medium uppercase tracking-[0.09em] text-[var(--text-muted)] m-0">
          Get started
        </h2>
        <TourLauncher skin="cms" config={tour} autoStart={isNew} />
      </div>
      <div className="flex gap-3.5 flex-wrap">
        {features.map(({ key, title, desc, to }) => {
          const Icon = ICONS[key] ?? FileText
          return (
            <Link key={key} to={to} data-tour={`start-${key}`} className="no-underline flex-1 min-w-[180px]">
              <div className="cms-card h-full px-[18px] py-4 transition-[border-color,box-shadow] duration-150 hover:border-[var(--lito-gold)] hover:shadow-[var(--shadow-md)]">
                <Icon size={18} className="text-[var(--lito-gold)] mb-2.5" aria-hidden="true" />
                <div className="font-body text-[13px] font-medium text-[var(--text-primary)]">{title}</div>
                <div className="font-body text-[11px] text-[var(--text-muted)] mt-0.5">{desc}</div>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
