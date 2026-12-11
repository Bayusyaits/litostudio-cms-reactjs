// Dropdown (with a "Save" row for new values) for category/tag inputs: general entries and the website's own; owners/admins can save new ones.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getErrorMessage, slugify, useToast, useWebsiteStore } from '@litostudio/ui-cms'
import { categoryService, tagService } from '@/services/taxonomy.service'
import { useCanManage } from '@/hooks/useCanManage'

export interface TaxonomyOption { name: string; general: boolean }

// eslint-disable-next-line react-refresh/only-export-components -- shared with this file's tests and callers; a full reload on edit is fine
export function useTaxonomyOptions(kind: 'categories' | 'tags', enabled = true) {
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const canSave = useCanManage()
  const qc = useQueryClient()
  const toast = useToast()
  const service = kind === 'categories' ? categoryService : tagService

  // Same query keys as the Categories and Tags pages, so both stay in step.
  const { data } = useQuery({
    queryKey: [kind, siteId],
    queryFn: async (): Promise<{ data: { name: string; is_general?: boolean }[] }> => service.getList(siteId!),
    enabled: enabled && !!siteId,
    staleTime: 2 * 60 * 1000,
  })
  const options: TaxonomyOption[] = (data?.data ?? []).map((r) => ({ name: r.name, general: !!r.is_general }))

  const create = useMutation({
    mutationFn: (name: string): Promise<unknown> => service.create({ site_id: siteId!, name, slug: slugify(name) }),
    onSuccess: (_r, name) => {
      void qc.invalidateQueries({ queryKey: [kind, siteId] })
      toast.show({ message: `“${name}” saved to your ${kind}`, variant: 'success' })
    },
    onError: (err) => toast.show({ message: 'Could not save', description: getErrorMessage(err), variant: 'error' }),
  })

  return { options, save: canSave && siteId && !create.isPending ? (name: string) => create.mutate(name) : undefined }
}

const ROW = 'w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left font-body text-sm bg-transparent border-none cursor-pointer hover:bg-[var(--cms-surface-2)]'

export function SuggestionList({ options, onPick, newName, onSave }: {
  options: TaxonomyOption[]
  onPick: (name: string) => void
  /** Typed value that isn't in the list yet; with onSave it gets a "Save" row. */
  newName?: string
  onSave?: () => void
}) {
  const canSaveNew = !!newName && !!onSave
  if (!options.length && !canSaveNew) return null
  return (
    // onMouseDown: act before the input loses focus.
    <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-md border border-[var(--lito-border)] bg-[var(--cms-card-bg)] shadow-lg py-1">
      {options.map((o) => (
        <li key={o.name}>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); onPick(o.name) }} className={`${ROW} text-[var(--text-primary)]`}>
            <span className="truncate">{o.name}</span>
            {o.general && <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">General</span>}
          </button>
        </li>
      ))}
      {canSaveNew && (
        <li className={options.length ? 'border-t border-[var(--lito-border)]' : ''}>
          <button type="button" onMouseDown={(e) => { e.preventDefault(); onSave() }} className={`${ROW} text-[var(--lito-teal)] font-medium`}>
            <span className="truncate">Save “{newName}”</span>
            <span className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">to my list</span>
          </button>
        </li>
      )}
    </ul>
  )
}
