// Account > General: actions that cannot be undone, kept apart from everyday settings.
import { useWebsiteStore } from '@litostudio/ui-cms'

export function DangerZone() {
  const activeSite = useWebsiteStore((s) => s.activeSite)
  return (
    <div className="cms-card border border-[rgba(163,48,40,0.25)] overflow-hidden">
      <div className="px-6 pt-[18px] pb-3.5 border-b border-[rgba(163,48,40,0.15)]">
        <h2 className="font-body text-sm font-medium text-[var(--cms-danger)]">Danger zone</h2>
        <p className="font-body text-[11px] text-[var(--text-muted)] mt-px">
          Irreversible actions — proceed with caution
        </p>
      </div>
      <div className="px-6 py-4 flex items-center justify-between gap-4">
        <div>
          <div className="font-body text-[13px] font-medium text-[var(--text-muted)]">
            Delete this website
          </div>
          <div className="font-body text-[11px] text-[var(--text-muted)]">
            Permanently removes the website and all its content
          </div>
        </div>
        <button
          type="button"
          disabled={!activeSite}
          className={`px-4 py-[7px] rounded-full bg-[var(--cms-danger-bg)] text-[var(--cms-danger)] border border-[rgba(163,48,40,0.25)] text-xs font-medium cursor-pointer font-body whitespace-nowrap ${!activeSite ? 'opacity-40' : ''}`}
        >
          Delete website
        </button>
      </div>
    </div>
  )
}
