// General brands (Lito Studio's shared product-brand list): visible to every workspace, read-only here.
import { useQuery } from '@tanstack/react-query'
import { getErrorMessage } from '@litostudio/ui-cms'
import { brandService } from '@/services/catalog.service'

export function GeneralBrandsList({ search }: { search: string }) {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['general-brands', search],
    queryFn: () => brandService.search(search),
    staleTime: 5 * 60 * 1000,
  })

  return (
    <section className="cms-card p-5 space-y-3" aria-labelledby="general-brands">
      <div>
        <h2 id="general-brands" className="font-body text-sm font-semibold text-[var(--text-primary)]">General brands</h2>
        <p className="font-body text-xs text-[var(--text-muted)] mt-0.5">
          Available to every workspace in the product form. Showing up to 100; use the search box to find others.
        </p>
      </div>
      {isLoading && <p className="font-body text-sm text-[var(--text-muted)]">Loading…</p>}
      {!!error && <p className="font-body text-sm text-[var(--s-danger)]" role="alert">{getErrorMessage(error)}</p>}
      {!isLoading && !error && data.length === 0 && <p className="font-body text-sm text-[var(--text-muted)]">No general brand matches.</p>}
      <ul className="flex flex-wrap gap-2 max-h-72 overflow-y-auto">
        {data.map((b) => (
          <li key={b.id} className="rounded-full border border-[var(--lito-border)] px-3 py-1 font-body text-xs text-[var(--text-primary)]">{b.name}</li>
        ))}
      </ul>
    </section>
  )
}
