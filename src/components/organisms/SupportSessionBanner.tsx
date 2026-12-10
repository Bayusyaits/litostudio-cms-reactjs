// Always visible while a platform admin works inside a customer's organization (DECISIONS #6).
import { http, useOrgStore } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'

export function SupportSessionBanner() {
  const support = useAuthStore((s) => s.support)
  const orgName = useOrgStore((s) => s.org?.name)
  if (!support) return null

  const end = async () => {
    try {
      await http.post('/api/v1/auth/impersonation/end', {})
    } finally {
      useAuthStore.getState().fullLogout('/login')
    }
  }
  const until = new Date(support.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <div role="status" className="flex flex-wrap items-center justify-center gap-3 px-5 py-2 bg-[#8A6520] text-white">
      <p className="font-body text-xs m-0">
        Support session in <strong>{orgName ?? 'a customer organization'}</strong>. Changes are recorded. Ends at {until}.
      </p>
      <button type="button" onClick={() => void end()} className="font-body text-xs font-semibold underline bg-transparent border-none text-white cursor-pointer">
        End support session
      </button>
    </div>
  )
}
