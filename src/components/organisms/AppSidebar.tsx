import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { authService } from '@/services/auth.service'
import { NavLink, useLocation, Link } from 'react-router-dom'
import { useInboxCounts } from '@/hooks/useInboxCounts'
import { useMenuTree } from '@/hooks/useMenuTree'
import { useVerification } from '@/hooks/useVerification'
import { VerifiedBadge } from '@/modules/settings/verification/VerifiedBadge'
import {
  LayoutDashboard, FileText, BookOpen, Image, Film, MapPin,
  Megaphone, Globe, Settings, Users, BarChart2, Search,
  LogOut, Tag, Hash, Palette, Sliders,
  Package, Layers, MessageSquare, HelpCircle, Puzzle,
  Briefcase, Quote, DollarSign, Tv2, MessageCircle, LifeBuoy,
  Store, ShoppingBag, Mail, Inbox, Bot, Link2, Rocket, FileSpreadsheet,
  Building2, Languages, Truck, Scale, Percent, Award, Settings2, Upload,
  RotateCcw, Newspaper, LayoutGrid, Lock, PanelTop, PanelBottom, CreditCard, Plug, ShieldCheck, Receipt,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth.store'
import { useThemeStore } from '@/stores/theme.store'
import { type MenuNode } from '@/services/menu.service'
import { WorkspaceSwitcher, useWebsiteStore } from '@litostudio/ui-cms'

// 2026-08-10 (MARKETING-PRICING-PLAN.md, user-confirmed via AskUserQuestion —
// "Show locked with + upsell tooltip"): locked/lockReason are optional so
// FALLBACK_NAV (no gating info available while the tree endpoint hasn't
// loaded) doesn't need every entry updated — `undefined` renders unlocked,
// same fail-open trade-off already documented on FALLBACK_NAV below.
interface NavItem { label: string; icon: React.ElementType; to: string; locked?: boolean; lockReason?: string | null }
interface NavSection { section: string; items: NavItem[] }

// 2026-07-21 (admin-menu role/addon/flag/plan gating): the sidebar is now
// data-driven from GET /api/v1/cms/sites/:siteId/menu (visibility already
// resolved server-side — see cms-menu.routes.ts). This name->component map
// resolves the icon column (a lucide-react name string in cms_menu_items,
// maintained via the cms-superadmin "Admin Menu" page) back to the same
// components this file already imported for the old static array.
// BUG FIX (QA-AUDIT-2026-08-05.md finding 2.4): this map was missing
// 'RotateCcw', the icon slug seeded by migrations/20260722170000_cms_menu_returns.sql
// for the "Returns" nav item — it silently fell back to the generic Package
// icon instead of throwing, so the gap was invisible in normal use. Kept the
// Package fallback in treeToSections() below for any *future* icon-name
// drift (new menu row added without a matching import here), but the fix
// for a known, currently-seeded slug is to just add the import.
const ICONS: Record<string, React.ElementType> = {
  LayoutDashboard, FileText, BookOpen, Image, Film, MapPin,
  Megaphone, Globe, Settings, Users, BarChart2, Search,
  Tag, Hash, Palette, Sliders,
  Package, Layers, MessageSquare, HelpCircle, Puzzle,
  Briefcase, Quote, DollarSign, Tv2, MessageCircle, LifeBuoy,
  Store, ShoppingBag, Mail, Inbox, Bot, Link2, Rocket, FileSpreadsheet,
  Building2, Languages, Truck, Scale, Percent, Award, Settings2, Upload,
  RotateCcw, Newspaper, LayoutGrid,
  // 2026-09-25: Header / Footer editors (migrations/20260925101000_cms_menu_header_footer_editor.sql)
  PanelTop, PanelBottom,
  // 2026-12-09: Settings › Billing (migrations/20261209190000_cms_menu_billing.sql)
  CreditCard,
  // 2026-12-09: Settings › Website connection (migrations/20261209200000_cms_menu_website_connection.sql)
  Plug,
  // 2026-12-10: Settings › Security / two-factor (migrations/20261210110000_cms_menu_security.sql)
  ShieldCheck,
  // 2026-12-21: Commerce › Accounting (migrations/20261221130000_cms_menu_accounting.sql)
  Receipt,
}

// Fail-open fallback — used only while the menu tree is loading/erroring, or
// before a site is selected (the endpoint needs a siteId). Mirrors the old
// static NAV array's shape exactly, so a transient API hiccup shows the same
// baseline menu instead of an empty sidebar. Server-resolved gating (the
// addon/role/flag/plan checks) simply isn't applied during this fallback
// window — same trade-off the old addonSlug fail-open comment already
// accepted here, just widened from one gate to all of them.
const FALLBACK_NAV: NavSection[] = [
  { section: 'Overview', items: [
    { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard' },
    { label: 'Analytics', icon: BarChart2, to: '/analytics' },
  ] },
  { section: 'Content', items: [
    { label: 'Stories', icon: FileText, to: '/stories' },
    // 2026-08-10 (user-requested independence split): Blog and Portfolio are
    // now independent CMS modules (own list/edit pages, own content_type),
    // placed right after Stories per user's explicit choice — see
    // migrations/20260810140000_seed_blog_portfolio_cms_menu.sql for the
    // server-driven nav (this fallback array is only used while that tree
    // is loading/erroring).
    { label: 'Blog', icon: Newspaper, to: '/blog' },
    { label: 'Portfolio', icon: LayoutGrid, to: '/portfolio' },
    { label: 'Journal', icon: BookOpen, to: '/journal' },
    // 2026-08-10 (user-requested independence split, follow-up to Blog/
    // Portfolio): News and Article are now independent CMS modules —
    // see migrations/20260810160000_seed_news_article_cms_menu.sql for the
    // server-driven nav (this fallback array is only used while that tree
    // is loading/erroring).
    { label: 'News', icon: Newspaper, to: '/news' },
    { label: 'Article', icon: FileText, to: '/articles' },
    { label: 'Gallery', icon: Image, to: '/gallery' },
    { label: 'Media', icon: Film, to: '/media' },
    // 2026-08-11 (Our Team / Careers build) — see
    // migrations/20260811120000_seed_team_careers_cms_menu.sql for the
    // server-driven nav (this fallback array is only used while that tree
    // is loading/erroring). Named 'Team Members' (not 'Team') to stay
    // distinct from Administration › Team (org member invites/roles).
    { label: 'Team Members', icon: Users, to: '/team-members' },
    { label: 'Careers', icon: Briefcase, to: '/careers' },
    { label: 'Pages', icon: Globe, to: '/pages' },
    // 2026-09-25: Header / Footer editors — server-driven entries seeded by
    // migrations/20260925101000_cms_menu_header_footer_editor.sql.
    { label: 'Header', icon: PanelTop, to: '/site-header' },
    { label: 'Footer', icon: PanelBottom, to: '/site-footer' },
  ] },
  { section: 'Settings', items: [
    { label: 'Settings', icon: Settings, to: '/settings' },
  ] },
]

function treeToSections(tree: MenuNode[]): NavSection[] {
  return tree
    .filter((node) => node.children.length > 0)
    .map((node) => ({
      section: node.label,
      items: node.children.map((c) => ({
        label: c.label,
        icon: ICONS[c.icon] ?? Package,
        to: c.path,
        locked: c.locked,
        lockReason: c.lockReason,
      })),
    }))
}

// Bug fix (2026-07): react-router's NavLink does prefix matching by default
// (no `end` prop here), so a parent route whose path is a literal prefix of
// a sibling nav item's path lights up alongside it — e.g. on
// /settings/localization, both "Settings" (to="/settings") and "Labels"
// (to="/settings/localization") matched as active. The same collision
// exists for "Products" (/products) vs "Catalog Import"
// (/products/mass-upload). Adding `end` to just the parent items would fix
// those two but silently break the still-desired case where "Products"
// should stay highlighted on /products/:id/edit (no separate nav entry for
// product-edit). Instead: compute the single most-specific (longest) nav
// path that matches the current pathname across ALL nav items, and treat
// only that one path as active. This naturally resolves both prefix
// collisions above while preserving sub-route highlighting for routes that
// have no sibling nav item claiming a more specific path.
function useActiveNavPath(sections: NavSection[]): string | null {
  const { pathname } = useLocation()
  const allPaths = sections.flatMap((s) => s.items.map((i) => i.to))
  const matches = allPaths.filter((p) => pathname === p || pathname.startsWith(`${p}/`))
  if (matches.length === 0) return null
  return matches.reduce((longest, p) => (p.length > longest.length ? p : longest))
}

// Menu path -> inbox with something waiting for the team.
const INBOX_KEY: Record<string, 'support' | 'chat' | 'comments' | 'messages'> = {
  '/support': 'support', '/chat': 'chat', '/comments': 'comments', '/messages': 'messages',
}

/** Label with the typed letters marked, so the match is visible in the menu. */
function Highlight({ text, query }: { text: string; query: string }) {
  const i = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-[rgba(212,168,83,0.35)] text-inherit rounded-[2px] px-px">{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  )
}

function NavBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span
      aria-label={`${count} unread`}
      className="ml-auto shrink-0 min-w-[18px] h-[18px] px-[5px] rounded-full bg-[#D92D20] text-white text-[10px] font-semibold leading-[18px] text-center font-body"
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

function UserWidget() {
  const { user, fullLogout } = useAuthStore()
  const initials = user?.full_name
    ? user.full_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '?'
  const verified = useVerification().data

  return (
    <div className="border-t border-[var(--cms-sidebar-div)] px-4 py-3 flex items-center gap-[10px]">
      <Link to="/account" title="My profile" className="flex-1 min-w-0 flex items-center gap-[10px] no-underline">
        {/* Avatar */}
        {user?.avatar_url ? (
          <img
            src={user.avatar_url}
            alt={user.full_name ?? 'User'}
            className="w-8 h-8 rounded-full object-cover shrink-0"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-[rgba(212,168,83,0.15)] flex items-center justify-center shrink-0 font-body text-xs font-medium text-[var(--lito-gold)]">
            {initials}
          </div>
        )}

        {/* Name + role */}
        <div className="flex-1 min-w-0">
          <div className="font-body text-xs font-medium text-[rgba(247,244,238,0.80)] flex items-center gap-1 min-w-0">
            <span className="truncate">{user?.full_name ?? user?.email ?? 'User'}</span>
            {verified?.identity?.verified_at && <VerifiedBadge label="Identity verified" size={12} />}
          </div>
          <div className="font-body text-[10px] text-[var(--cms-sidebar-label)] capitalize flex items-center gap-1">
            {user?.org_role ?? 'Member'}
            {verified?.business?.verified_at && <span className="normal-case inline-flex items-center gap-0.5 ml-1"><VerifiedBadge label="Business verified" size={11} />Business</span>}
          </div>
        </div>
      </Link>

      {/* Logout */}
      <button
        type="button"
        onClick={() => void authService.signOut().catch(() => {}).finally(() => fullLogout('/login'))}
        title="Log out"
        aria-label="Log out"
        className="bg-transparent border-none p-1.5 cursor-pointer text-[var(--cms-sidebar-label)] flex rounded transition-[color,background] duration-150 shrink-0 hover:text-[#A33028] hover:bg-[rgba(163,48,40,0.1)]"
      >
        <LogOut size={14} />
      </button>
    </div>
  )
}

export function AppSidebar() {
  const { sidebarOpen } = useThemeStore()
  const { activeSite } = useWebsiteStore()

  // 2026-07-21 (admin-menu role/addon/flag/plan gating): visibility is now
  // resolved server-side (role rank + org add-ons + site feature flags +
  // org plan) — see menu.service.ts / cms-menu.routes.ts. 5 min staleTime
  // matches the addon system's own cache TTL (addons.routes.ts CACHE_TTL);
  // a superadmin toggle still reaches this menu within that window without
  // polling on every render.
  const menuQuery = useMenuTree(activeSite?.id)
  // Fail open (no site selected yet, still loading, or the fetch errored):
  // fall back to a small baseline menu rather than an empty sidebar — same
  // trade-off the old addonSlug fail-open comment already accepted here,
  // just widened from one gate to all of them. The backend routes remain
  // the real enforcement point regardless of what this menu shows.
  const allSections: NavSection[] = menuQuery.data ? treeToSections(menuQuery.data) : FALLBACK_NAV
  const [query, setQuery] = useState('')
  const q = query.trim()
  const sections = useMemo(
    () => q ? allSections.map((s) => ({ ...s, items: s.items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())) })) : allSections,
    [allSections, q],
  )
  const activeNavPath = useActiveNavPath(allSections)
  const inbox = useInboxCounts().data
  const qc = useQueryClient()
  const { pathname } = useLocation()
  // Opening or leaving an inbox changes what is unread, so re-check on every page change.
  useEffect(() => { void qc.invalidateQueries({ queryKey: ['inbox'] }) }, [pathname, qc])
  const unread = (to: string) => { const k = INBOX_KEY[to]; return k ? inbox?.[k] ?? 0 : 0 }

  if (!sidebarOpen) return null

  return (
    <aside className="w-[var(--cms-sidebar-w)] shrink-0 h-screen bg-[var(--cms-sidebar-bg)] flex flex-col border-r border-[rgba(247,244,238,0.04)] overflow-hidden">
      {/* Logo */}
      <div className="px-5 pt-4 pb-3 border-b border-[rgba(247,244,238,0.06)] shrink-0">
        <img
          src="/logo/logo-horizontal-white.png"
          alt="Lito Studio"
          className="h-[22px] object-contain object-left"
        />
      </div>

      {/* Workspace switcher */}
      <WorkspaceSwitcher />

      {/* Menu search */}
      <div className="px-4 pt-2 pb-1 shrink-0">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--cms-sidebar-label)] pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
            placeholder="Search menu"
            aria-label="Search menu"
            className="w-full h-8 pl-8 pr-2 rounded-md bg-[rgba(247,244,238,0.06)] border border-[rgba(247,244,238,0.08)] text-[12px] font-body text-[var(--cms-sidebar-text,#F7F4EE)] placeholder:text-[var(--cms-sidebar-label)] outline-none focus:border-[rgba(247,244,238,0.25)]"
          />
        </div>
      </div>

      {/* Nav */}
      <nav className="cms-scroll flex-1 py-2">
        {q && sections.every((s) => s.items.length === 0) && (
          <p className="px-5 py-3 text-[12px] font-body text-[var(--cms-sidebar-label)]">No menu matches "{q}"</p>
        )}
        {sections.map(({ section, items: visibleItems }) => {
          if (visibleItems.length === 0) return null
          return (
            <div key={section} className="mb-1">
              {/* Section label */}
              <div className="px-5 pt-[10px] pb-1 text-[10px] font-medium uppercase tracking-[0.10em] text-[var(--cms-sidebar-label)] font-body">
                {section}
              </div>

              {visibleItems.map(({ label, icon: Icon, to, locked, lockReason }) => (
                locked ? (
                  // Locked items stay visible but disabled, with the reason as a tooltip. Typing the address
                  // still shows the upgrade notice (LockedFeatureGate).
                  <span
                    key={to}
                    role="link"
                    aria-disabled="true"
                    title={lockReason ?? 'Requires an add-on or plan upgrade'}
                    className="cms-nav-item flex justify-between opacity-70 cursor-not-allowed"
                  >
                    <span className="flex items-center gap-[9px] min-w-0">
                      <Icon size={15} className="shrink-0 opacity-85" />
                      <span className="leading-none truncate"><Highlight text={label} query={q} /></span>
                    </span>
                    <Lock size={12} className="shrink-0 opacity-70" aria-hidden="true" />
                  </span>
                ) : (
                  <NavLink
                    key={to}
                    to={to}
                    // Bug fix (2026-07): must pass className as a FUNCTION here.
                    // When className is a plain string, react-router's NavLink
                    // (v6.30, see node_modules/react-router-dom/dist/
                    // react-router-dom.development.js ~line 889-897) auto-appends
                    // its OWN "active" class computed from ITS OWN prefix-match
                    // isActive — completely ignoring/on top of whatever string we
                    // pass. That's why passing a plain template string here still
                    // produced "active" on "Settings" while on
                    // /settings/localization (NavLink's own prefix match: "/settings"
                    // is a prefix of "/settings/localization"), regardless of our
                    // activeNavPath computation. Passing a function opts out of
                    // that auto-append entirely — NavLink then uses exactly what
                    // this function returns.
                    className={() => `cms-nav-item flex ${to === activeNavPath ? 'active' : ''}`}
                  >
                    <Icon size={15} className="shrink-0 opacity-85" />
                    <span className="leading-none truncate"><Highlight text={label} query={q} /></span>
                    <NavBadge count={unread(to)} />
                  </NavLink>
                )
              ))}

              <div className="h-px mx-4 mt-1.5 bg-[var(--cms-sidebar-div)]" />
            </div>
          )
        })}
      </nav>

      {/* User widget */}
      <UserWidget />
    </aside>
  )
}
