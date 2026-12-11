import { forwardRef, useState } from 'react'
import { Briefcase, LayoutGrid, Minus, Plus, Tag } from 'lucide-react'
import { Button, ScanButton } from '@litostudio/ui-cms'
import type { PosCatalog, PosProduct } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { Packages } from './Packages'
import { packagesOf, type Package, filterProducts, findByCode, isSoldOut, needsChoices, usePosCart, type CatalogFilter } from '../posCart'

interface Props {
  catalog: PosCatalog
  /** Called with a variant when the code of one variant was entered. */
  onPick: (product: PosProduct, variantId?: string) => void
  onScanCamera: () => void
  onPickPackage?: (pack: Package) => void
}

const ALL: CatalogFilter = { q: '', type: 'all', group: '', inStock: false }

export const Catalog = forwardRef<HTMLInputElement, Props>(function Catalog({ catalog, onPick, onScanCamera, onPickPackage }, searchRef) {
  const [filter, setFilter] = useState<CatalogFilter>(ALL)
  const set = (patch: Partial<CatalogFilter>) => setFilter((f) => ({ ...f, ...patch }))
  const { lines, setQuantity, remove } = usePosCart()
  const products = filterProducts(catalog, filter)
  const count = (of: Partial<CatalogFilter>) => filterProducts(catalog, { ...ALL, ...of }).length
  const services = count({ type: 'service' })
  const tiles = [
    { key: 'all', name: 'All', icon: LayoutGrid, items: catalog.products.length, patch: { type: 'all' as const, group: '' } },
    ...(services ? [{ key: 'services', name: 'Services', icon: Briefcase, items: services, patch: { type: 'service' as const, group: '' } }] : []),
    ...catalog.categories.map((c) => ({ key: `category:${c.id}`, name: c.name, icon: Tag, image: c.image_url, items: count({ group: `category:${c.id}` }), patch: { type: 'all' as const, group: `category:${c.id}` } })),
    // So that every item can be reached by a tile.
    ...(catalog.categories.length && count({ group: 'category:none' })
      ? [{ key: 'category:none', name: 'Other', icon: Tag, items: count({ group: 'category:none' }), patch: { type: 'all' as const, group: 'category:none' } }]
      : []),
  ]

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 p-4" aria-label="Products">
      <div className="flex items-center gap-2">
        <input ref={searchRef} className="cms-input" autoFocus value={filter.q} aria-label="Search products"
          placeholder="Search name or SKU, or scan a barcode"
          onChange={(e) => set({ q: e.target.value })}
          // A hardware scanner types the code and presses Enter.
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            const found = findByCode(catalog.products, filter.q)
            if (!found) return
            onPick(found.product, found.variantId)
            set({ q: '' })
          }} />
        <ScanButton skin="cms" onClick={onScanCamera} />
        <label className="shrink-0 flex items-center gap-2 font-body text-xs text-[var(--text-primary)] cursor-pointer">
          <input type="checkbox" checked={filter.inStock} onChange={(e) => set({ inStock: e.target.checked })} />
          In stock only
        </label>
      </div>

      {onPickPackage && !filter.q.trim() && <Packages packages={packagesOf(catalog)} onPick={onPickPackage} />}

      <h2 className="m-0 font-display text-lg text-[var(--text-primary)]">Categories</h2>
      <div className="flex gap-3 overflow-x-auto shrink-0 pb-1" role="group" aria-label="Categories and collections">
        {tiles.map((tile) => {
          const { key, name, icon: Icon, items, patch } = tile
          const active = (filter.group || (filter.type === 'service' ? 'services' : 'all')) === key
          return (
            <button key={key} type="button" aria-pressed={active} onClick={() => set(patch)}
              className={`shrink-0 w-28 rounded-2xl border p-3 flex flex-col items-center gap-2 font-body cursor-pointer shadow-sm ${active
                ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)] text-white'
                : 'border-[var(--lito-border)] bg-[var(--cms-card-bg)] text-[var(--text-primary)]'}`}>
              <span className={`w-11 h-11 rounded-full flex items-center justify-center overflow-hidden ${active ? 'bg-white' : 'bg-[var(--lito-teal)]/15'}`}>
                {'image' in tile && tile.image
                  ? <img src={tile.image} alt="" className="w-full h-full object-cover" />
                  : <Icon className="w-5 h-5 text-[var(--lito-teal)]" aria-hidden />}
              </span>
              <span className="w-full text-center">
                <span className="block text-xs font-semibold truncate">{name}</span>
                <span className={`block text-[11px] ${active ? 'text-white/80' : 'text-[var(--text-muted)]'}`}>{items} item{items === 1 ? '' : 's'}</span>
              </span>
            </button>
          )
        })}
      </div>

      <h2 className="m-0 font-display text-lg text-[var(--text-primary)]">Menu</h2>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {products.length === 0 && (
          <div className="font-body text-sm text-[var(--text-muted)] space-y-2">
            <p className="m-0">{catalog.products.length ? 'Nothing matches.' : 'No published products or services yet.'}</p>
            {catalog.products.length > 0 && <Button skin="cms" variant="secondary" size="sm" onClick={() => setFilter(ALL)}>Show everything</Button>}
          </div>
        )}
        <ul className="m-0 p-0 list-none grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))' }}>
          {products.map((p) => {
            // The stepper is for items with nothing to choose; the others open the popup again.
            const line = needsChoices(p) ? undefined : lines.find((l) => l.key === `${p.id}::`)
            const inCart = lines.some((l) => l.product_id === p.id)
            const soldOut = isSoldOut(p)
            const price = Number(p.price ?? p.variants[0]?.price ?? 0)
            // Struck through like on the website: the price before the offer, else the compare-at price.
            const was = p.offer ? price : p.compare_at_price && p.compare_at_price > price ? Number(p.compare_at_price) : null
            const pick = (e: React.MouseEvent<HTMLButtonElement>) => {
              // Otherwise a scanner's Enter would press this button again.
              e.currentTarget.blur()
              onPick(p)
            }
            return (
              <li key={p.id} className={`rounded-2xl border p-2 flex flex-col gap-2 bg-[var(--cms-card-bg)] ${inCart ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/5' : 'border-[var(--lito-border)]'} ${soldOut ? 'opacity-50' : ''}`}>
                <button type="button" disabled={soldOut} onClick={pick}
                  className="relative flex-1 text-left flex flex-col gap-1.5 bg-transparent border-0 p-0 cursor-pointer disabled:cursor-not-allowed">
                  {p.image
                    ? <img src={p.image} alt="" loading="lazy" className="w-full aspect-[4/3] object-cover rounded-xl" />
                    : <span className="block w-full aspect-[4/3] rounded-xl bg-[var(--cms-main-bg)]" />}
                  {p.offer && <span className="absolute top-2 left-2 rounded-full bg-[var(--lito-gold)] px-2 py-0.5 font-body text-[11px] font-semibold text-black">{p.offer.percent}% off</span>}
                  {soldOut && <span className="absolute top-2 right-2 rounded-full bg-black/70 px-2 py-0.5 font-body text-[11px] text-white">Sold out</span>}
                  <span className="font-body text-sm font-semibold text-[var(--text-primary)] line-clamp-1">{p.name}</span>
                  {p.description && <span className="font-body text-xs text-[var(--text-muted)] line-clamp-2">{p.description}</span>}
                  <span className="font-body text-[11px] text-[var(--text-muted)]">
                    {p.type === 'service' ? 'Service' : p.sku ?? 'Product'}
                    {p.variants.length > 0 && ` · ${p.variants.length} variants`}
                    {!soldOut && p.stock !== null && !p.variants.length ? ` · ${p.stock} left` : ''}
                  </span>
                  <span className="font-body text-base font-semibold text-[var(--lito-teal)] mt-auto">
                    {formatIdr(p.offer?.price ?? price)}
                    {was !== null && <s className="ml-2 font-normal text-xs text-[var(--text-muted)]">{formatIdr(was)}</s>}
                  </span>
                </button>
                {line ? (
                  <div className="flex items-center justify-between rounded-full bg-[var(--cms-main-bg)] p-1 font-body text-sm text-[var(--text-primary)]">
                    <Button skin="cms" size="icon" variant="secondary" aria-label={`Take one ${p.name} out`} onClick={() => (line.quantity > 1 ? setQuantity(line.key, line.quantity - 1) : remove(line.key))}><Minus className="w-4 h-4" /></Button>
                    <span aria-label={`${p.name} in basket`}>{line.quantity}</span>
                    <Button skin="cms" size="icon" aria-label={`Add one more ${p.name}`} disabled={line.stock !== null && line.quantity >= line.stock} onClick={() => setQuantity(line.key, line.quantity + 1)}><Plus className="w-4 h-4" /></Button>
                  </div>
                ) : (
                  <Button skin="cms" size="sm" className="w-full !rounded-full" disabled={soldOut} onClick={pick} aria-label={`Add ${p.name}`}>
                    <Plus className="w-4 h-4 mr-1" aria-hidden />Add
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
})
