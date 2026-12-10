import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { useMenuTree } from '@/hooks/useMenuTree'
import { Link, useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { http, useOrgStore, useWebsiteStore } from '@litostudio/ui-cms'
import { articleService } from '@/services/content.service'
import { nextStep } from './nextStep'

type Listing = { data?: unknown[] }

export function NextStepButton() {
  const hasOrg = useOrgStore((s) => !!s.org)
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const { pathname } = useLocation()

  // Asked again after each navigation, so saving the first page or article moves the button on.
  const progress = useQuery({
    queryKey: ['next-step', siteId, pathname],
    queryFn: async () => {
      // Pages the user added themselves; the ones onboarding creates do not count.
      const pages = await http.get<Listing>(`/api/v1/cms/content/pages?site_id=${siteId}&limit=1&added=true`)
      if (!pages.data?.length) return { hasPage: false, hasArticle: false }
      const articles = (await articleService.getList({ site_id: siteId!, limit: 1 })) as Listing
      return { hasPage: true, hasArticle: !!articles.data?.length }
    },
    enabled: !!siteId,
    placeholderData: keepPreviousData,
  })
  // Already knows what the plan locks.
  const menu = useMenuTree(siteId)

  const hasWebsite = hasOrg && !!siteId
  if (hasWebsite && !progress.data) return null

  const step = nextStep({
    hasWebsite,
    hasPage: !!progress.data?.hasPage,
    hasArticle: !!progress.data?.hasArticle,
    productsLocked: !!menu.data?.flatMap((s) => s.children).find((n) => n.path === '/products')?.locked,
  })

  return (
    <Link to={step.to} className="cms-btn cms-btn-primary">
      <Plus size={12} aria-hidden />
      {step.label}
    </Link>
  )
}
