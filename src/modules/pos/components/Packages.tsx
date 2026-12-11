// Packages are the store's collections: one tap puts all their products in the order.
import { PackagePlus } from 'lucide-react'
import { Button } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import { packageBlock, type Package } from '../posCart'

export function Packages({ packages, onPick }: { packages: Package[]; onPick: (pack: Package) => void }) {
  if (!packages.length) return null
  return (
    <div className="shrink-0 space-y-2">
      <h2 className="m-0 font-display text-lg text-[var(--text-primary)]">Packages</h2>
      <ul className="m-0 p-0 pb-1 list-none flex gap-3 overflow-x-auto">
        {packages.map((pack) => {
          const image = pack.image ?? pack.products.find((p) => p.image)?.image
          const addable = pack.products.filter((p) => !packageBlock(p))
          const from = addable.reduce((s, p) => s + Number(p.offer?.price ?? p.price ?? p.variants[0]?.price ?? 0), 0)
          const choose = addable.some((p) => p.variants.length)
          return (
            <li key={pack.id} className="shrink-0 w-64 rounded-2xl border border-[var(--lito-border)] bg-[var(--cms-card-bg)] p-2 flex gap-3 font-body">
              {image
                ? <img src={image} alt="" loading="lazy" className="w-20 h-20 rounded-xl object-cover shrink-0" />
                : <span className="w-20 h-20 rounded-xl bg-[var(--cms-main-bg)] shrink-0 flex items-center justify-center"><PackagePlus className="w-6 h-6 text-[var(--lito-teal)]" aria-hidden /></span>}
              <div className="flex-1 min-w-0 flex flex-col">
                <span className="text-sm font-semibold text-[var(--text-primary)] truncate">{pack.name}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{pack.products.length} products{choose && ' · choose variants'}</span>
                <span className="text-sm font-semibold text-[var(--lito-teal)]">{choose && 'from '}{formatIdr(from)}</span>
                <Button skin="cms" size="sm" className="mt-auto !rounded-full" disabled={!addable.length} aria-label={`Add package ${pack.name}`} onClick={() => onPick(pack)}>
                  Add package
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
