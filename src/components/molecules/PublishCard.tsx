/**
 * PublishCard: the sidebar panel of every editor. One visibility select (draft, published, scheduled, archived) and
 * two buttons: Save, which stores the item with the chosen visibility, and Cancel, which leaves without saving.
 */

import { cn } from '@/lib/utils'
import { Button, Select, usePublishLimit } from '@litostudio/ui-cms'
import type { ContentStatus } from '@litostudio/ui-cms'
import { isPublishedStatus } from '@litostudio/ui-cms'
import { isoToLocalInput } from '@/lib/utils'

const STATUS_OPTIONS: { value: ContentStatus; label: string }[] = [
  { value: 'draft',     label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'archived',  label: 'Archived' },
]

interface PublishCardProps {
  status: ContentStatus
  onStatusChange: (status: ContentStatus) => void
  onSave: () => void
  onCancel: () => void
  isSaving?: boolean
  className?: string
  lastSaved?: string | null
  /** ISO time a 'scheduled' item goes live. Pass both props to show the date picker. */
  scheduledAt?: string | null
  onScheduledAtChange?: (iso: string | null) => void
}

export function PublishCard({
  status,
  onStatusChange,
  onSave,
  onCancel,
  isSaving,
  className,
  lastSaved,
  scheduledAt,
  onScheduledAtChange,
}: PublishCardProps) {
  // Only going live is limited; saving as draft, scheduled or archived never is.
  const limit = usePublishLimit()
  const blocked = isPublishedStatus(status) ? null : limit
  return (
    <div className={cn('cms-card overflow-hidden', className)}>
      <div className="px-4 py-3 border-b border-[var(--lito-border)]">
        <span className="font-body text-sm font-semibold text-[var(--text-primary)]">Publishing</span>
      </div>

      <div className="p-4 space-y-4">
        {/* Status selector */}
        <div className="space-y-1.5">
          <label className="cms-label">Visibility</label>
          <Select
            className="w-full"
            value={isPublishedStatus(status) ? 'published' : status}
            onChange={(v) => onStatusChange(v as ContentStatus)}
            disabled={isSaving}
            options={STATUS_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label }))}
          />
        </div>

        {status === 'scheduled' && onScheduledAtChange && (
          <div className="space-y-1.5">
            <label className="cms-label" htmlFor="publish-card-schedule">Go live on</label>
            <input
              id="publish-card-schedule"
              type="datetime-local"
              className="cms-input w-full"
              value={scheduledAt ? isoToLocalInput(scheduledAt) : ''}
              onChange={(e) => onScheduledAtChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
              disabled={isSaving}
              aria-invalid={!scheduledAt}
            />
            {!scheduledAt && <p className="font-body text-[11px] text-[var(--s-danger)]" role="alert">Pick a date and time, otherwise this item will not go live.</p>}
          </div>
        )}

        {lastSaved && <p className="m-0 font-body text-[10px] text-[var(--text-faint)]">Saved {lastSaved}</p>}

        <div className="flex flex-col gap-2">
          <Button skin="cms" type="button" variant="primary" size="sm" loading={isSaving} disabled={Boolean(blocked)} onClick={onSave} className="w-full justify-center">
            Save
          </Button>
          <Button skin="cms" type="button" variant="secondary" size="sm" disabled={isSaving} onClick={onCancel} className="w-full justify-center">
            Cancel
          </Button>
          {blocked && <p className="font-body text-[11px] text-[var(--text-muted)] m-0" role="status">{blocked}</p>}
        </div>
      </div>
    </div>
  )
}
