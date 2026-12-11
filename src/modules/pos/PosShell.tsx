// Point of Sale layout: its own menu inside the content area; the CMS sidebar and header stay as they are.
import { useEffect, useRef } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Armchair, History, Settings, ShoppingCart } from 'lucide-react'
import { getErrorMessage, posService, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import { usePosCart } from './posCart'
import { saveDraft } from './posDraft'

const SAVE_AFTER_MS = 800

/** Saves the current order shortly after it changes, and once more when the till is left. */
function useAutoSave(siteId: string | null) {
  const toast = useToast()
  const qc = useQueryClient()
  const saleId = usePosCart((s) => s.saleId)
  const store = useRef<(id: string) => void>(() => {})
  store.current = (id) => {
    void saveDraft(id)
      .then(() => qc.invalidateQueries({ queryKey: ['pos', 'holds', id] }))
      .catch((e: unknown) => { toast.show({ message: 'Draft not saved', description: getErrorMessage(e), variant: 'error' }) })
  }
  useEffect(() => {
    if (!siteId) return
    const timer = setTimeout(() => store.current(siteId), SAVE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [siteId, saleId])
  useEffect(() => () => { if (siteId) void saveDraft(siteId).catch(() => {}) }, [siteId])
}

export default function PosShell() {
  const { activeSite } = useWebsiteStore()
  const { siteId, openSite } = usePosCart()
  useEffect(() => { if (activeSite) openSite(activeSite.id) }, [activeSite, openSite])
  const ready = !!activeSite && siteId === activeSite.id
  useAutoSave(ready ? siteId : null)
  const catalog = useQuery({ queryKey: ['pos', 'catalog', siteId], queryFn: () => posService.catalog(siteId!), enabled: ready })

  if (!activeSite) return <p className="p-6 font-body text-sm">Choose a website first.</p>
  const menu = [
    { to: '/pos', label: 'Sell', icon: ShoppingCart, end: true },
    ...(catalog.data?.business.order_types.includes('dine_in') ? [{ to: '/pos/tables', label: 'Tables', icon: Armchair, end: false }] : []),
    { to: '/pos/history', label: 'History', icon: History, end: false },
    { to: '/pos/settings', label: 'Settings', icon: Settings, end: false },
  ]
  return (
    <div className="flex-1 min-h-0 flex">
      <nav aria-label="Point of Sale" className="w-[72px] shrink-0 border-r border-[var(--lito-border)] bg-[var(--cms-card-bg)] flex flex-col items-center gap-1 py-3 print:hidden">
        {menu.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => `w-14 py-2 rounded-lg flex flex-col items-center gap-1 font-body text-[11px] no-underline ${isActive ? 'bg-[var(--cms-btn-bg)] text-[var(--cms-btn-fg)]' : 'text-[var(--text-muted)] hover:bg-[var(--cms-main-bg)]'}`}>
            <Icon className="w-5 h-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      {/* Wait for the basket to belong to this website before showing anything that reads it. */}
      {ready && <div key={activeSite.id} className="flex-1 min-w-0 min-h-0 flex flex-col"><Outlet context={{ siteId: activeSite.id, siteName: activeSite.name }} /></div>}
    </div>
  )
}
