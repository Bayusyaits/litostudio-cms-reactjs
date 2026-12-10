/**
 * ProductVideoField — single optional product video (products.video_url).
 *
 * Deferred upload: selecting a file only registers it in draftMediaStore and
 * previews it locally (blob: URL). ProductWizardPage uploads it to the CDN
 * (and creates the `media` row) only when the user saves a draft or publishes.
 */
import { useRef, useState } from 'react'
import { draftMediaStore, MEDIA_VIDEO_MAX_BYTES } from '@litostudio/ui-cms'

const ACCEPTED = ['video/mp4', 'video/webm'] // must match backend ALLOWED_MEDIA_MIME_TYPES
const MAX_BYTES = MEDIA_VIDEO_MAX_BYTES

interface ProductVideoFieldProps {
  value: string | null
  onChange: (url: string | null) => void
  siteId?: string | null
}

export function ProductVideoField({ value, onChange }: ProductVideoFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploading = false // upload happens on product save, not on file select
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    if (!ACCEPTED.includes(file.type)) {
      setError('Only MP4 or WebM videos are allowed.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError(`File must be under ${Math.round(MAX_BYTES / 1024 / 1024)} MB.`)
      return
    }
    // Deferred upload: nothing is sent to the CDN here. The file is held in
    // memory and previewed locally (blob: URL); ProductWizardPage uploads it
    // (draftMediaStore.resolveUrl) only when the user saves a draft / publishes.
    if (value?.startsWith('blob:')) draftMediaStore.revokeDraft(value)
    onChange(draftMediaStore.registerDraft(file, 'products/video'))
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  function handleRemove() {
    if (value?.startsWith('blob:')) draftMediaStore.revokeDraft(value)
    onChange(null)
  }

  return (
    <div className="space-y-1.5">
      <label className="cms-label">Product Video (optional)</label>

      {value ? (
        <div className="space-y-2">
          <video src={value} controls className="w-full max-w-[360px] rounded-lg border border-[var(--lito-border)]" />
          <div className="flex items-center gap-2">
            <button type="button" className="cms-btn cms-btn-ghost cms-btn-sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              {uploading ? 'Uploading…' : 'Replace'}
            </button>
            <button type="button" className="font-body text-xs text-[var(--s-danger)] hover:underline" onClick={handleRemove}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="cms-btn cms-btn-ghost cms-btn-sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? 'Uploading…' : 'Upload video'}
        </button>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED.join(',')}
        className="sr-only"
        onChange={(e) => void handleFile(e.target.files?.[0])}
        aria-label="Upload product video"
      />

      {error && <p className="font-body text-xs text-[var(--s-danger)]">{error}</p>}
      <p className="font-body text-[11px] text-[var(--text-faint)]">MP4 or WebM — up to {MAX_BYTES / 1024 / 1024} MB, depending on your plan. Uploaded when you save the product. Shown first in the product's media carousel on the storefront.</p>
    </div>
  )
}
