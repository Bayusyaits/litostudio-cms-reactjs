import type { EngagementRow } from '@litostudio/ui-cms'
import { useMemo, useState } from 'react'
import { Package, Trash2, Plus, Pencil, LayoutTemplate, Search, X, Upload, CornerDownRight } from 'lucide-react'
import { Button, SearchInput, DataTable, Select, type DataTableColumn as Column } from '@litostudio/ui-cms'
import { formatMoney, formatRelative } from '@/lib/utils'
import type { Product, ProductType } from '@/types/content.types'
import { InlineCell } from '@/components/molecules/InlineCell'
import { StatusSelect } from '@/components/molecules/StatusSelect'
import { ProductsReportsPanel } from './ProductsReportsPanel'

type ProductVariant = NonNullable<Product['variants']>[number]
/** A table row: a product, or one of its variants (id `v:<variantId>`, variantOf set). */
type ListRow = Product & { variantOf?: ProductVariant; parentId?: string }

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  product: 'Product',
  service: 'Service',
  package: 'Package',
}

const PRODUCT_TYPE_COLORS: Record<ProductType, string> = {
  product: 'rgba(26,74,90,0.08)',
  service: 'rgba(212,168,83,0.12)',
  package: 'rgba(107,101,96,0.10)',
}

const PRODUCT_TYPE_TEXT: Record<ProductType, string> = {
  product: 'var(--lito-teal)',
  service: 'var(--lito-gold-deep)',
  package: 'var(--text-muted)',
}

function ProductTypeBadge({ type }: { type: ProductType }) {
  return (
    <span
      className="py-[3px] px-[9px] rounded-full text-[11px] font-medium font-body"
      style={{
        background: PRODUCT_TYPE_COLORS[type] ?? 'rgba(107,101,96,0.10)',
        color: PRODUCT_TYPE_TEXT[type] ?? 'var(--text-muted)',
      }}
    >
      {PRODUCT_TYPE_LABELS[type] ?? type}
    </span>
  )
}

// 2026-07-25 bug fix (QA audit, Medium-High #9): hardcoded to USD regardless
// of the product's actual currency — the rest of the platform (storefront,
// pricing forms) treats IDR as the default and products carry their own
// `currency` field. A normally-IDR-priced product previously rendered as
// e.g. "$150,000.00" in this list.
function formatPrice(price: number | null, currency?: string | null): string {
  return price === null ? '—' : formatMoney(price, currency)
}

/** Warning at <5, danger at <3 — same thresholds as the buyer-facing
 * "Only N left" message on the storefront, just applied per-product here
 * instead of per-variant. */
function StockCell({ product }: { product: Product }) {
  if (!product.stock_tracked || product.stock_total == null) {
    return <span className="font-body text-xs text-[var(--text-muted)]">—</span>
  }
  const stock = product.stock_total
  const color = stock < 3 ? 'var(--s-danger, #c0392b)' : stock < 5 ? '#b8860b' : 'var(--text-primary)'
  const weight = stock < 5 ? 600 : 400
  return (
    <span className="font-body text-sm" style={{ color, fontWeight: weight }}>
      {stock}
      {stock < 3 && <span className="ml-1 text-[10px] uppercase tracking-[0.05em]">Critical</span>}
      {stock >= 3 && stock < 5 && <span className="ml-1 text-[10px] uppercase tracking-[0.05em]">Low</span>}
    </span>
  )
}

interface Filter {
  search: string
  status: string
  product_type: ProductType | ''
  page: number
  limit: number
}

interface Props {
  products: Product[]
  meta?: { total: number; page: number; limit: number }
  isLoading: boolean
  filter: Filter
  setFilter: (f: Partial<Filter>) => void
  selectedIds: string[]
  onSelect: (id: string, checked: boolean) => void
  onSelectAll: (checked: boolean) => void
  onNew: () => void
  /** Saves one edited variant cell (name, price, status) of a product; rejects when the save fails. */
  onVariantSave: (productId: string, variantId: string, payload: Record<string, unknown>, patch: (v: ProductVariant) => ProductVariant) => Promise<void>
  /** Saves one edited cell; rejects when the save fails. */
  onInlineSave: (id: string, payload: Record<string, unknown>, patchRow: (row: Product) => Product) => Promise<void>
  onImport: () => void
  onEdit: (id: string) => void
  onOpenEditor: (id: string) => void
  onDelete: (id: string) => void
  onBulkDelete: (ids: string[]) => void
  /** 2026-09-09 scanner feature: the ScanButton rendered inside the search
   * input's trailing slot (owned by the container, which has the token/
   * site-id/navigation context the scan hook needs). Optional so this view
   * still renders fine standalone/in tests without it. */
  scanButton?: React.ReactNode
  /** Live cart / wishlist / order counts by product id (Business+). Undefined leaves the columns out. */
  engagement?: Map<string, EngagementRow>
}

function FeedbackTotal({ row }: { row?: EngagementRow }) {
  if (!row) return <span className="font-body text-xs text-[var(--text-primary)]">—</span>
  const reviews = row.review_count ?? 0
  const comments = row.comment_count ?? 0
  const detail = `${reviews} review${reviews === 1 ? '' : 's'}, ${comments} comment${comments === 1 ? '' : 's'}`
  return <span className="font-body text-xs text-[var(--text-primary)]" title={detail} aria-label={detail}>{reviews + comments}</span>
}

export function ProductsPageView({
  products, meta, isLoading, filter, setFilter,
  selectedIds, onSelect, onSelectAll,
  onNew, onImport, onEdit, onOpenEditor, onDelete, onBulkDelete,
  scanButton, engagement, onInlineSave, onVariantSave,
}: Props) {
  const [tab, setTab] = useState<'products' | 'reports'>('products')

  // 2026-07-25 bug fix (QA audit, High #6): this used to filter only the
  // already-fetched page client-side, silently losing rows outside the
  // current page while `meta.total` kept reporting the unfiltered count.
  // `product_type` is now sent to the backend (ProductsPageContainer) and
  // filtered/paginated there, so the list here is already correct — no
  // client-side re-filtering needed or wanted.

  const baseColumns: Column<Product>[] = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      render: (product) => (
        <div className="flex items-center gap-3">
          {/* BUG FIX (2026-08-24, thumbnail audit): this cell rendered a
              static <Package> icon unconditionally — never read
              `product.cover_image` at all, so every row showed the same
              generic box regardless of whether an image was uploaded. Now
              shows the real cover image when present, falling back to the
              Package icon on missing/broken images via onError. */}
          <div className="w-9 h-9 rounded bg-[var(--lito-cream-alt)] flex items-center justify-center flex-shrink-0 overflow-hidden">
            {product.cover_image
              ? (
                  <img
                    src={product.cover_image}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none'
                      e.currentTarget.nextElementSibling?.classList.remove('hidden')
                    }}
                  />
                )
              : null}
            <Package className={`w-4 h-4 text-[var(--text-muted)] ${product.cover_image ? 'hidden' : ''}`} aria-hidden />
          </div>
          <div className="min-w-0 w-[260px]">
            <InlineCell
              label={`Name of ${product.name}`} value={product.name} required maxLength={200}
              onSave={(v) => onInlineSave(product.id, { translation: { locale: 'id', title: v } }, (r) => ({ ...r, name: String(v) }))}
            />
            <p className="font-body text-xs text-[var(--text-muted)] pl-2">{product.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'product_type',
      header: 'Type',
      width: '110px',
      render: (product) => <ProductTypeBadge type={product.product_type} />,
    },
    // FEATURE (2026-08-24, user request): merchant enters SKU in the wizard's
    // Information step (ProductInformationForm) and it's stored/returned fine
    // (`products.sku` column, present on the list API response) — this table
    // just never had a column for it, so it looked like the value silently
    // never saved even though it did.
    {
      key: 'sku',
      header: 'SKU',
      width: '150px',
      render: (product) => (
        <InlineCell
          label={`SKU of ${product.name}`} value={product.sku ?? null} placeholder="SKU-001" maxLength={64}
          onSave={(v) => onInlineSave(product.id, { sku: v || null }, (r) => ({ ...r, sku: v ? String(v) : null }))}
        />
      ),
    },
    {
      key: 'price',
      header: 'Price',
      width: '160px',
      render: (product) => (
        <InlineCell
          label={`Price of ${product.name}`} type="number" min={0} align="right" value={product.price} placeholder="150000" currency={product.currency}
          onSave={(v) => onInlineSave(product.id, { price: v }, (r) => ({ ...r, price: v as number | null }))}
        />
      ),
    },
    {
      key: 'stock_total',
      header: 'Stock',
      width: '90px',
      render: (product) => <StockCell product={product} />,
    },
    ...(engagement
      ? [
          ...([['cart_count', 'In carts'], ['wishlist_count', 'Wishlists'], ['order_count', 'Success orders']] as const).map(([key, header]): Column<Product> => ({
            key,
            header,
            width: '100px',
            render: (product) => <span className="font-body text-xs text-[var(--text-primary)]">{engagement.get(product.id)?.[key] ?? '—'}</span>,
          })),
          {
            key: 'feedback_count',
            header: 'Reviews & comments',
            width: '130px',
            render: (product) => <FeedbackTotal row={engagement.get(product.id)} />,
          } satisfies Column<Product>,
        ]
      : []),
    {
      key: 'sort_order',
      header: 'Order',
      width: '80px',
      render: (product) => (
        <InlineCell
          label={`Order of ${product.name}`} type="number" integer min={0} align="right" value={product.sort_order} required placeholder="0"
          onSave={(v) => onInlineSave(product.id, { sort_order: v }, (r) => ({ ...r, sort_order: Number(v) }))}
        />
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '140px',
      render: (product) => (
        <StatusSelect
          value={product.status} label={`Status of ${product.name}`}
          onSave={(v) => onInlineSave(product.id, { status: v }, (r) => ({ ...r, status: v as Product['status'] }))}
        />
      ),
    },
    {
      key: 'updated_at',
      header: 'Updated',
      sortable: true,
      width: '120px',
      render: (product) => (
        <span className="font-body text-xs text-[var(--text-muted)]">
          {formatRelative(product.updated_at)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '96px',
      render: (product) => (
        <div className="flex items-center justify-end gap-1">
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onEdit(product.id)} aria-label="Edit" title="Edit">
            <Pencil className="w-3.5 h-3.5" />
          </Button>
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onOpenEditor(product.id)} aria-label="Open editor" title="Open block editor">
            <LayoutTemplate className="w-3.5 h-3.5 text-[var(--lito-teal)]" />
          </Button>
          <Button skin="cms" size="icon" variant="ghost" onClick={() => onDelete(product.id)} aria-label="Delete">
            <Trash2 className="w-3.5 h-3.5 text-[var(--s-danger)]" />
          </Button>
        </div>
      ),
    },
  ]

  // Variants sit under their product, indented. They only fill name, SKU, price and stock; the rest stays blank.
  const rows: ListRow[] = useMemo(() => products.flatMap((p) => [
    p as ListRow,
    ...(p.variants ?? []).map((v) => ({ ...p, id: `v:${v.id}`, variantOf: v, parentId: p.id }) as ListRow),
  ]), [products])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const columns: Column<ListRow>[] = useMemo(() => baseColumns.map((c) => ({
    ...c,
    render: (row: ListRow, i: number) => {
      const v = row.variantOf
      if (!v) return c.render?.(row, i)
      if (c.key === 'name') {
        const opts = Object.values(v.options ?? {}).join(' / ')
        return (
          <div className="flex items-center gap-1 pl-6 w-[260px]">
            <CornerDownRight className="w-3.5 h-3.5 text-[var(--text-muted)] flex-shrink-0" aria-hidden />
            <div className="min-w-0 flex-1">
              <InlineCell
                label={`Name of variant ${v.name}`} value={v.name} required maxLength={120}
                onSave={(x) => onVariantSave(row.parentId!, v.id, { name: x }, (o) => ({ ...o, name: String(x) }))}
              />
              {opts && <p className="font-body text-xs text-[var(--text-muted)] pl-2">{opts}</p>}
            </div>
          </div>
        )
      }
      const save = (payload: Record<string, unknown>, patch: (x: ProductVariant) => ProductVariant) => onVariantSave(row.parentId!, v.id, payload, patch)
      if (c.key === 'sku') return <span className="font-body text-xs text-[var(--text-muted)] font-mono pl-2 whitespace-nowrap">{v.sku || '—'}</span>
      if (c.key === 'price') {
        return (
          <InlineCell
            label={`Price of ${v.name}`} type="number" min={0} align="right" value={v.price} placeholder={formatPrice(row.price, row.currency)}
            currency={row.currency}
            onSave={(x) => save({ price: x }, (o) => ({ ...o, price: x as number | null }))}
          />
        )
      }
      if (c.key === 'stock_total') return <span className="font-body text-xs text-[var(--text-muted)]">{v.stock_total ?? '—'}</span>
      if (c.key === 'status') {
        return (
          <StatusSelect
            value={v.status} label={`Status of ${v.name}`} options={['active', 'archived']}
            onSave={(x) => save({ status: x }, (o) => ({ ...o, status: x }))}
          />
        )
      }
      return null
    },
  })), [products, engagement, onInlineSave, onVariantSave])
  // A variant row is not a product: it cannot be ticked for bulk delete.
  const onSelectRow = (id: string, checked: boolean) => { if (!id.startsWith('v:')) onSelect(id, checked) }

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">Products</h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
            {meta ? `${meta.total} product${meta.total !== 1 ? 's' : ''}` : 'Manage products, services and packages'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button skin="cms" variant="secondary" leftIcon={<Upload className="w-4 h-4" />} onClick={onImport}>
            Import CSV
          </Button>
          <Button skin="cms" leftIcon={<Plus className="w-4 h-4" />} onClick={onNew}>
            New Product
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-[var(--lito-border)]">
        <button type="button" className={`cms-tab ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>
          Products
        </button>
        <button type="button" className={`cms-tab ${tab === 'reports' ? 'active' : ''}`} onClick={() => setTab('reports')}>
          Reports
        </button>
      </div>

      {tab === 'products' && (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            <SearchInput
              skin="cms"
              icon={<Search className="w-3.5 h-3.5" />}
              clearIcon={<X className="w-3.5 h-3.5" />}
              value={filter.search}
              onChange={(search) => setFilter({ search, page: 1 })}
              placeholder="Search products, SKU, barcode…"
              className="w-64"
              trailingSlot={scanButton}
            />
            <Select
              className="w-44"
              value={filter.product_type}
              onChange={(v) => setFilter({ product_type: v as ProductType | '', page: 1 })}
              options={[
                { value: '', label: 'All types' },
                { value: 'product', label: 'Product' },
                { value: 'service', label: 'Service' },
                { value: 'package', label: 'Package' },
              ]}
            />
            <Select
              className="w-40"
              value={filter.status}
              onChange={(v) => setFilter({ status: v, page: 1 })}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'active', label: 'Active' },
                { value: 'draft', label: 'Draft' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
          </div>

          <div className="cms-card overflow-hidden">
            <DataTable
              data={rows}
              columns={columns}
              keyField="id"
              loading={isLoading}
              selectedIds={selectedIds}
              onSelect={onSelectRow}
              onSelectAll={onSelectAll}
              emptyTitle="No products yet"
              emptyDescription="Create your first product, service or package"
              emptyIcon={<Package />}
              bulkActions={[
                {
                  key: 'delete',
                  label: 'Delete',
                  icon: <Trash2 className="w-3.5 h-3.5" />,
                  variant: 'danger',
                  onClick: onBulkDelete,
                },
              ]}
            />
          </div>
        </>
      )}

      {tab === 'reports' && <ProductsReportsPanel />}
    </div>
  )
}
