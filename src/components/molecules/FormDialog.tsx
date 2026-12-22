// Add / edit dialog for list pages that don't have an editor route of their own.
import { useRef } from 'react'
import { X } from 'lucide-react'
import { BusyScope, Button, useFocusTrap } from '@litostudio/ui-cms'

export function FormDialog({ title, saving, saveLabel, onClose, onSubmit, children }: {
  title: string
  saving: boolean
  saveLabel: string
  onClose: () => void
  onSubmit: () => void
  children: React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  // While saving, the dialog can't be dismissed by Escape, backdrop or X, and nothing inside is clickable.
  const close = () => { if (!saving) onClose() }
  useFocusTrap(ref, true, close)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="bg-[var(--cms-card-bg)] rounded-xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <BusyScope busy={saving}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--lito-border)]">
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg bg-transparent border-none cursor-pointer text-[var(--text-muted)]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit() }} className="p-6 space-y-4">
          {children}
          <div className="flex justify-end gap-2 pt-2">
            <Button skin="cms" type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button skin="cms" type="submit" disabled={saving}>{saving ? 'Saving…' : saveLabel}</Button>
          </div>
        </form>
        </BusyScope>
      </div>
    </div>
  )
}
