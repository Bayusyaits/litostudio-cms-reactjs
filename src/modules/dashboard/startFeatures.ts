// The four things a new workspace should try first, following what its plan unlocks (the same menu locks
// the sidebar shows). Drives the dashboard cards and the welcome tour.
import type { MenuNode } from '@/services/menu.service'

export interface StartFeature {
  key: string
  title: string
  desc: string
  /** Button text in the tour. */
  action: string
  to: string
}

const MODULES: Record<string, Omit<StartFeature, 'key'> & { menu: string }> = {
  products:   { menu: '/products',   to: '/products',   title: 'Add your products', action: 'Add products',    desc: 'List what you sell, with price and stock.' },
  blog:       { menu: '/blog',       to: '/blog',       title: 'Write a blog post', action: 'Open Blog',       desc: 'Share news and stories with your visitors.' },
  promotions: { menu: '/promotions', to: '/promotions', title: 'Run a promotion',   action: 'Open Promotions', desc: 'Create discounts and coupon codes.' },
  campaigns:  { menu: '/campaigns',  to: '/campaigns',  title: 'Start a campaign',  action: 'Open Campaigns',  desc: 'Put an offer or an event in the spotlight.' },
  stories:    { menu: '/stories',    to: '/stories',    title: 'Tell a story',      action: 'Open Stories',    desc: 'Publish longer articles with photos.' },
  gallery:    { menu: '/gallery',    to: '/gallery',    title: 'Show your gallery', action: 'Open Gallery',    desc: 'Upload photos of your work.' },
  media:      { menu: '/media',      to: '/media',      title: 'Upload media',      action: 'Open Media',      desc: 'Add photos and videos to use on your pages.' },
}

/** One module is taken from each group: the first the plan unlocks. */
const GROUPS = [
  ['products', 'blog'],
  ['promotions', 'campaigns', 'stories', 'gallery', 'media'],
]

export function startFeatures(tree: MenuNode[]): StartFeature[] {
  const items = tree.flatMap((section) => section.children)
  const open = new Set(items.filter((item) => !item.locked).map((item) => item.path))
  // Without the online store the website has only Home, About and Contact: edit those instead of adding pages.
  const store = open.has('/products')

  const page: StartFeature = store
    ? { key: 'page', title: 'Create a page', action: 'Create a page', to: '/pages/new', desc: 'Add a page and build it with blocks.' }
    : { key: 'page', title: 'Edit your pages', action: 'Open Pages', to: '/pages', desc: 'Your plan has Home, About and Contact. Open one and make it yours.' }

  const modules = GROUPS.flatMap((group) => {
    const key = group.find((k) => open.has(MODULES[k]!.menu))
    if (!key) return []
    const { menu: _menu, ...feature } = MODULES[key]!
    return [{ key, ...feature }]
  })

  const publish: StartFeature = { key: 'publish', title: 'Publish your website', action: 'Go to Deployments', to: '/deployments', desc: 'Press Deploy Now to put your latest changes live.' }

  return [page, ...modules, publish]
}
