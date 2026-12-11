// "Import CSV" for a module page: template, upload, plan limit and export in one dialog.
// The rules live in the backend (apps/backend/src/modules/csv).
import { downloadBlob } from '@/lib/utils'
import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Upload } from 'lucide-react'
import { Button, Modal, Spinner, http, useWebsiteStore } from '@litostudio/ui-cms'
import { useAuthStore } from '@/stores/auth.store'
import type { ApiResponse } from '@/types/api.types'
import { CsvPreview, type CsvPreviewData } from './CsvPreview'

export type CsvModuleKey =
  | 'blog' | 'stories' | 'journal' | 'articles' | 'news' | 'portfolio' | 'destinations'
  | 'collections' | 'categories' | 'faqs' | 'newsletter' | 'reviews'
  | 'services' | 'testimonials' | 'pricing'

interface ModuleInfo {
  columns: string[]
  required: string[]
  example: Record<string, string>
  updatable: boolean
  max_rows: number
  hints?: Record<string, string>
  quota: { max: number; used: number } | null
}

interface ImportResult { imported: number; updated: number; skipped: number; errors: Array<{ row: number; message: string }> }

const quote = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.')

export function CsvImportButton({ module, label }: { module: CsvModuleKey; label: string }) {
  const role = useAuthStore((s) => s.user?.org_role)
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const [open, setOpen] = useState(false)

  // Viewers cannot import; the API refuses them too.
  if (!siteId || !role || role === 'viewer') return null
  return (
    <>
      <Button skin="cms" variant="secondary" leftIcon={<Upload className="w-4 h-4" />} onClick={() => setOpen(true)}>
        Import CSV
      </Button>
      {open && <CsvImportDialog module={module} label={label} siteId={siteId} onClose={() => setOpen(false)} />}
    </>
  )
}

function CsvImportDialog({ module, label, siteId, onClose }: { module: CsvModuleKey; label: string; siteId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ name: string; content: string } | null>(null)
  const [updateExisting, setUpdateExisting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [preview, setPreview] = useState<CsvPreviewData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const info = useQuery({
    queryKey: ['csv-info', module, siteId],
    queryFn: async () => (await http.get<ApiResponse<ModuleInfo>>(`/api/v1/cms/csv/${module}/info`, { params: { site_id: siteId } })).data,
    retry: false,
    staleTime: 0,
    meta: { silent: true },
  })
  const data = info.data
  const room = data?.quota ? Math.max(0, data.quota.max - data.quota.used) : null

  const downloadTemplate = () => {
    if (!data) return
    const csv = [data.columns.join(','), data.columns.map((c) => quote(data.example[c] ?? '')).join(',')].join('\n')
    downloadBlob(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }), `${module}-template.csv`)
  }

  const exportCurrent = async () => {
    setError(null)
    try {
      downloadBlob(await http.get<Blob>(`/api/v1/cms/csv/${module}/export`, { params: { site_id: siteId }, responseType: 'blob' }), `${module}.csv`)
    } catch (err) {
      setError(message(err))
    }
  }

  const send = <T,>(action: 'preview' | 'import', content: string, update: boolean) =>
    http.post<ApiResponse<T>>(`/api/v1/cms/csv/${module}/${action}`, { site_id: siteId, csv_content: content, update_existing: update })

  /** Checks the file; nothing is saved until the person confirms the list. */
  const check = async (content: string, update: boolean) => {
    setBusy(true)
    setPreview(null)
    setResult(null)
    setError(null)
    try {
      setPreview((await send<CsvPreviewData>('preview', content, update)).data)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  const choose = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    const content = await picked.text()
    setFile({ name: picked.name, content })
    await check(content, updateExisting)
  }

  const toggleUpdate = (checked: boolean) => {
    setUpdateExisting(checked)
    if (file) void check(file.content, checked)
  }

  const toSave = preview && preview.errors.length === 0 ? preview.rows.filter((r) => r.action !== 'skip').length : 0

  const confirm = async () => {
    if (!file || !toSave) return
    setBusy(true)
    setError(null)
    try {
      setResult((await send<ImportResult>('import', file.content, updateExisting)).data)
      setFile(null)
      setPreview(null)
      // The page behind the dialog shows the new items, and the remaining room changes.
      await queryClient.invalidateQueries()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Import ${label}`}
      subtitle="Add many items at once from a CSV file"
      width={720}
      closeIcon={<span aria-label="Close" style={{ fontSize: 16, lineHeight: 1 }}>×</span>}
      footer={
        <>
          <Button skin="cms" variant="ghost" onClick={onClose}>Close</Button>
          <Button skin="cms" onClick={confirm} disabled={!toSave || busy}>
            {busy ? 'Please wait…' : toSave ? `OK, save ${toSave} item${toSave > 1 ? 's' : ''}` : 'Save'}
          </Button>
        </>
      }
    >
      {info.isLoading && <Spinner className="w-5 h-5" />}
      {info.error && <p role="alert" className="text-sm text-[var(--s-danger)]">{message(info.error)}</p>}
      {data && (
        <div className="space-y-4 font-body text-sm text-[var(--text-primary)]">
          {data.quota && (
            <p className="p-3 rounded-[var(--radius-sm)] border border-[var(--lito-border)]">
              Your plan allows {data.quota.max} {label.toLowerCase()}. You have used {data.quota.used}, so you can add <strong>{room}</strong> more.
            </p>
          )}
          <p className="text-[var(--text-muted)]">
            Columns: {data.columns.map((c) => (data.required.includes(c) ? `${c}*` : c)).join(', ')}. Columns marked * are required.
            Up to {data.max_rows} rows. New items are saved as drafts. One row that is not valid rejects the whole file.
          </p>
          {data.hints && (
            <details>
              <summary className="cursor-pointer">Column rules</summary>
              <ul className="mt-1 text-xs text-[var(--text-muted)]">
                {data.columns.filter((c) => data.hints![c]).map((c) => <li key={c}><strong>{c}</strong>: {data.hints![c]}</li>)}
              </ul>
            </details>
          )}
          <div className="flex gap-2 flex-wrap">
            <Button skin="cms" variant="secondary" leftIcon={<Download className="w-4 h-4" />} onClick={downloadTemplate}>Download template</Button>
            <Button skin="cms" variant="ghost" onClick={exportCurrent}>Export current {label.toLowerCase()}</Button>
          </div>
          <div className="flex items-center gap-3">
            <Button skin="cms" variant="secondary" onClick={() => input.current?.click()}>Choose file</Button>
            <span className="text-[var(--text-muted)] truncate">{file?.name ?? 'No file chosen'}</span>
            <input ref={input} type="file" accept=".csv,text/csv" onChange={choose} className="sr-only" aria-label="CSV file" />
          </div>
          {data.updatable && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={updateExisting} onChange={(e) => toggleUpdate(e.target.checked)} />
              Update items that already exist (otherwise they are skipped)
            </label>
          )}
          {busy && <Spinner className="w-5 h-5" />}
          {preview && <CsvPreview data={preview} />}
          {preview && preview.errors.length === 0 && toSave === 0 && <p>Every item in this file already exists, so there is nothing to save.</p>}
          {error && <p role="alert" className="text-[var(--s-danger)]">{error}</p>}
          {result && (
            <div role="status" className="p-3 rounded-[var(--radius-sm)] border border-[var(--lito-border)]">
              <p className="font-medium">{result.imported} added, {result.updated} updated, {result.skipped} skipped.</p>
              {result.errors.length > 0 && (
                <ul className="mt-2 space-y-0.5 max-h-40 overflow-y-auto text-xs text-[var(--s-danger)]">
                  {result.errors.map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
