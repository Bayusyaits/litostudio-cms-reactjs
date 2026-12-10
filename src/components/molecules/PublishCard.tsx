/**
 * PublishCard — sidebar publish action panel (Shopify-style).
 *
 * Shows status selector, save draft button, and publish/unpublish button.
 * Emits onSave(status) — caller handles the API call.
 */

import { Globe, FileText, Archive, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, Select, usePublishLimit } from '@litostudio/ui-cms'
import type { ContentStatus } from '@litostudio/ui-cms'
import { isPublishedStatus } from '@litostudio/ui-cms'
import { isoToLocalInput } from '@/lib/utils'

const STATUS_OPTIONS: { value: ContentStatus; label: string; icon: React.ReactNode }[] = [
  { value: 'draft',     label: 'Draft',     icon: <FileText className="w-3.5 h-3.5" /> },
  { value: 'published', label: 'Published', icon: <Globe    className="w-3.5 h-3.5" /> },
  { value: 'scheduled', label: 'Scheduled', icon: <Clock    className="w-3.5 h-3.5" /> },
  { value: 'archived',  label: 'Archived',  icon: <Archive  className="w-3.5 h-3.5" /> },
]

interface PublishCardProps {
  status: ContentStatus
  onStatusChange: (status: ContentStatus) => void
  onSave: () => void
  onPublish?: () => void
  isSaving?: boolean
  isPublishing?: boolean
  /** show "Publish" button only when status !== 'published' */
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
  onPublish,
  isSaving,
  isPublishing,
  className,
  lastSaved,
  scheduledAt,
  onScheduledAtChange,
}: PublishCardProps) {
  // Unpublish and Save Draft are never limited.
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
            disabled={isSaving || isPublishing}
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
              disabled={isSaving || isPublishing}
              aria-invalid={!scheduledAt}
            />
            {!scheduledAt && <p className="font-body text-[11px] text-[var(--s-danger)]" role="alert">Pick a date and time, otherwise this item will not go live.</p>}
          </div>
        )}

        {/* Status badge row */}
        <div className="flex items-center gap-2">
          {STATUS_OPTIONS.find((o) => o.value === (isPublishedStatus(status) ? 'published' : status))?.icon}
          <span className={cn(
            'font-body text-xs font-medium',
            isPublishedStatus(status) && 'text-[var(--s-pub-fg)]',
            status === 'draft'        && 'text-[var(--s-draft-fg)]',
            status === 'archived'     && 'text-[var(--s-arch-fg)]',
          )}>
            {STATUS_OPTIONS.find((o) => o.value === (isPublishedStatus(status) ? 'published' : status))?.label}
          </span>
          {lastSaved && (
            <span className="ml-auto font-body text-[10px] text-[var(--text-faint)]">
              Saved {lastSaved}
            </span>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-2">
          <Button skin="cms"
            type="button"
            variant="secondary"
            size="sm"
            loading={isSaving}
            onClick={onSave}
            className="w-full justify-center"
          >
            Save Draft
          </Button>

          {!isPublishedStatus(status) && onPublish && (
            <Button skin="cms"
              type="button"
              variant="primary"
              size="sm"
              loading={isPublishing}
              disabled={Boolean(blocked)}
              onClick={onPublish}
              className="w-full justify-center"
            >
              Publish
            </Button>
          )}

          {blocked && onPublish && <p className="font-body text-[11px] text-[var(--text-muted)] m-0" role="status">{blocked}</p>}

          {isPublishedStatus(status) && onPublish && (
            <Button skin="cms"
              type="button"
              variant="ghost"
              size="sm"
              onClick={onPublish}
              className="w-full justify-center text-[var(--s-danger)]"
            >
              Unpublish
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
