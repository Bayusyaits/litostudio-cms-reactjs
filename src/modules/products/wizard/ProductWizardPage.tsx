/**
 * ProductWizardPage — replaces SimpleContentEditorPage for products
 * (product-editor rebuild, grill-me session 2026-07-22). Free navigation
 * between steps + draft-save-any-step: the product's core fields autosave
 * (same 2s-debounce pattern SimpleContentEditorPage already used), and each
 * child-resource step (variants, attributes, inventory, SEO) has its own
 * inline Save action — none of them require finishing the others first.
 *
 * Routes: /products/new (CREATE — only Information is usable until the
 * first save creates the row) and /products/:id/edit (EDIT — every step
 * unlocked).
 */
import { announceApplied, takeBuddyDraft, useBuddyPending, type BuddyProductDraft } from '@/lib/buddyDraft'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { draftMediaStore, formatTime, isPublishedStatus, useUnsavedChangesGuard, useWebsiteStore } from '@litostudio/ui-cms'
import type { ContentStatus } from '@litostudio/ui-cms'

import { ContentEditorLayout } from '@/components/organisms/ContentEditorLayout'
import { PublishCard } from '@/components/molecules/PublishCard'
import { VariantsCard } from '@/components/molecules/VariantsCard'
import { LocaleSwitcher } from '@/components/molecules/LocaleSwitcher'
import { useOrgLocales } from '@/hooks/useOrgLocales'
import { productInventoryService } from '@/services/catalog.service'
import { productsService } from '@/services/content.service'
import type { Product, ProductType } from '@/types/content.types'

import { WizardShell } from './WizardShell'
import { OfferingPanel } from '@/modules/offerings/OfferingPanel'
import { ProductInformationForm } from './components/ProductInformationForm'
import { CategorySelector } from './components/CategorySelector'
import { BrandSelector } from './components/BrandSelector'
import { CollectionMultiSelect } from './components/CollectionMultiSelect'
import { CampaignMultiSelect } from './components/CampaignMultiSelect'
import { DynamicAttributeForm } from './components/DynamicAttributeForm'
import { ProductMediaUploader } from './components/ProductMediaUploader'
import { InventoryEditor } from './components/InventoryEditor'
import { ProductPromotionsCard } from './components/ProductPromotionsCard'
import { PricingForm } from './components/PricingForm'
import { ShippingForm } from './components/ShippingForm'
import { SeoForm } from './components/SeoForm'
import { SizingForm, type SizeGuideColumn, type SizeGuideRow } from './components/SizingForm'

const STEPS = [
  { id: 'information', label: 'Information' },
  { id: 'category', label: 'Category & Brand' },
  { id: 'attributes', label: 'Attributes' },
  { id: 'media', label: 'Media' },
  { id: 'variants', label: 'Variants' },
  { id: 'sizing', label: 'Sizing' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'shipping', label: 'Shipping' },
  { id: 'seo', label: 'SEO' },
]

function slugify(str: string): string {
  return str.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 100)
}

export default function ProductWizardPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { activeSite } = useWebsiteStore()
  const isNew = !id

  // BUG FIX (2026-08-24, product not found / stale-id audit): this used to
  // destructure ONLY `data` — a 404 (deleted product, stale link, bad nav
  // from the list) left `product` silently `undefined` forever, with zero
  // signal to the user. The hydrate effect below already guards on
  // `if (!product) return`, so the wizard just rendered its blank/default
  // "new product" state (no image, empty name/description) at what looked
  // like a real edit URL — indistinguishable from a genuine data-mismatch
  // bug. Surfacing isLoading/isError lets the render below tell the two
  // apart and show an actual "not found" state instead of a blank form.
  const { data: product, isLoading: productLoading, isError: productError } = useQuery<Product>({
    queryKey: ['products', activeSite?.id, id],
    queryFn: () => productsService.getById(id!),
    enabled: !isNew && !!id,
    staleTime: 0,
    retry: false,
  })

  const [activeStep, setActiveStep] = useState('information')
  const [productId, setProductId] = useState<string | null>(id ?? null)

  // ── Locale (Phase 6 — MULTIPLE-LANGUAGE-PLAN.md CMS editor gap audit) ──
  // Was previously hardcoded `locale: 'id'` at save time (line ~264 below)
  // and `product.translations?.[0]` at hydrate time (no locale awareness at
  // all — confirmed via direct read of this file). Same self-correcting
  // default as SimpleContentEditorPage.tsx's Phase 6 fix: starts 'id'
  // (matches every existing org today), corrects to the org's real primary
  // locale once useOrgLocales() resolves, unless the editor has already
  // picked a locale manually.
  const { primaryLocale, isLoading: localesLoading } = useOrgLocales()
  const [locale, setLocale] = useState('id')
  const [localeTouched, setLocaleTouched] = useState(false)
  useEffect(() => {
    if (!localeTouched && !localesLoading && primaryLocale) setLocale(primaryLocale)
  }, [localeTouched, localesLoading, primaryLocale])
  const handleLocaleChange = useCallback((next: string) => {
    setLocale(next)
    setLocaleTouched(true)
  }, [])

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugLocked, setSlugLocked] = useState(false)
  const [sku, setSku] = useState('')
  const [description, setDescription] = useState('')
  const [sortOrder, setSortOrder] = useState('0')
  const [productType, setProductType] = useState<ProductType>('product')
  const [tags, setTags] = useState<string[]>([])
  const [status, setStatus] = useState<ContentStatus>('draft')
  const [scheduledAt, setScheduledAt] = useState<string | null>(null)

  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [brandId, setBrandId] = useState<string | null>(null)

  const [coverImage, setCoverImage] = useState<string | null>(null)
  const [images, setImages] = useState<string[]>([])
  const [videoUrl, setVideoUrl] = useState<string | null>(null)

  const [price, setPrice] = useState('')
  const [compareAtPrice, setCompareAtPrice] = useState('')
  const [costPrice, setCostPrice] = useState('')
  const [isFeatured, setIsFeatured] = useState(false)
  const [preOrder, setPreOrder] = useState(false)
  const [daysToShip, setDaysToShip] = useState('')

  const [isDigital, setIsDigital] = useState(false)
  const [digitalFileUrl, setDigitalFileUrl] = useState('')
  const [weightGrams, setWeightGrams] = useState('')
  const [lengthCm, setLengthCm] = useState('')
  const [widthCm, setWidthCm] = useState('')
  const [heightCm, setHeightCm] = useState('')
  const [biteshipCategory, setBiteshipCategory] = useState('')

  const [metaTitle, setMetaTitle] = useState('')
  const [metaDescription, setMetaDescription] = useState('')

  // "Tabel Ukuran" size chart (2026-08-24) — stored in extra.has_size_guide /
  // extra.size_guide, same jsonb-bucket pattern as pre_order/days_to_ship
  // below. See SizingForm.tsx's own header comment for why this is a
  // controlled values/onChange step rather than its own save endpoint.
  const [hasSizeGuide, setHasSizeGuide] = useState(false)
  const [sizeGuideColumns, setSizeGuideColumns] = useState<SizeGuideColumn[]>([])
  const [sizeGuideRows, setSizeGuideRows] = useState<SizeGuideRow[]>([])

  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const [minStock, setMinStock] = useState('')
  const [inventoryQuantity, setInventoryQuantity] = useState('0')
  const [inventoryTrackStock, setInventoryTrackStock] = useState(true)

  // Asks before leaving with edits that were not saved (autosave counts as saving; the language switch reloads fields).
  const { dialog: unsavedDialog, markSaved } = useUnsavedChangesGuard(
    {
      name, slug, sku, description, sortOrder, productType, tags, status, scheduledAt, categoryId, brandId, coverImage, images, videoUrl,
      price, compareAtPrice, costPrice, isFeatured, preOrder, daysToShip, isDigital, digitalFileUrl, weightGrams, lengthCm, widthCm,
      heightCm, biteshipCategory, metaTitle, metaDescription, hasSizeGuide, sizeGuideColumns, sizeGuideRows, minStock, inventoryQuantity, inventoryTrackStock,
    },
    { ready: !id || !!product, resetKey: locale },
  )

  // ── Hydrate entity-level (non-translated) fields (EDIT mode) ──────────
  // Deliberately does NOT depend on `locale` — everything here (slug, SKU,
  // category, price, images, inventory…) lives on the `products` row
  // itself, shared across every locale's product_translations row.
  const hasHydrated = useRef(false)
  useEffect(() => {
    if (!product) return
    hasHydrated.current = true
    setSlug(product.slug)
    setSlugLocked(true)
    setSku(product.sku ?? '')
    setProductType(product.product_type)
    setSortOrder(String(product.sort_order ?? 0))
    setTags(product.tags ?? [])
    setStatus(product.status)
    setScheduledAt((product as { publish_at?: string | null }).publish_at ?? null)
    setCategoryId(product.category_id ?? null)
    setBrandId(product.brand_id ?? null)
    setCoverImage(product.cover_image ?? null)
    setImages(product.images ?? [])
    setVideoUrl(product.video_url ?? null)
    setPrice(product.price != null ? String(product.price) : '')
    setCompareAtPrice(product.compare_at_price != null ? String(product.compare_at_price) : '')
    setCostPrice(product.cost_price != null ? String(product.cost_price) : '')
    setIsFeatured(!!product.is_featured)
    setPreOrder(!!(product.extra?.pre_order))
    setDaysToShip(product.extra?.days_to_ship != null ? String(product.extra.days_to_ship) : '')
    setIsDigital(!!product.is_digital)
    setDigitalFileUrl(product.digital_file_url ?? '')
    setWeightGrams(product.weight_grams != null ? String(product.weight_grams) : '')
    setLengthCm(product.length_cm != null ? String(product.length_cm) : '')
    setWidthCm(product.width_cm != null ? String(product.width_cm) : '')
    setHeightCm(product.height_cm != null ? String(product.height_cm) : '')
    setBiteshipCategory(product.biteship_category ?? '')
    setMinStock(product.extra?.min_stock_alert != null ? String(product.extra.min_stock_alert) : '')
    setHasSizeGuide(!!product.extra?.has_size_guide)
    setSizeGuideColumns(product.extra?.size_guide?.columns ?? [])
    setSizeGuideRows(product.extra?.size_guide?.rows ?? [])
    const productLevelInventory = product.inventory?.find((i) => i.variant_id === null)
    setInventoryQuantity(String(productLevelInventory?.quantity ?? 0))
    setInventoryTrackStock(productLevelInventory?.track_stock ?? true)
  }, [product])

  // ── Hydrate translation-level fields (EDIT mode) ──────────────────────
  // 2026-08-11 (Phase 6): was `product.translations?.[0]` — always the
  // first row regardless of which locale that happened to be, and with no
  // way to switch. Re-runs when `locale` changes (<LocaleSwitcher> below)
  // so name/description/meta show THAT locale's translation, or blank
  // fields when it doesn't exist yet (a new translation, not another
  // locale's content silently mislabeled).
  useEffect(() => {
    if (!product) return
    const t = product.translations?.find((tr) => tr.locale === locale)
    // 2026-07-25 bug fix (QA audit, Critical #1): `product_translations` has
    // no `title` column — only `name`. Reading `t?.title` always returned
    // undefined, so this field loaded empty and autosave then PATCHed the
    // product with an empty name, silently blanking every product opened
    // for editing. Read the real column instead.
    setName(t?.name ?? '')
    // Same class of bug: the wizard's Description field was hydrated from
    // `excerpt`, but the save payload below wrote to a key the backend
    // never persists to `excerpt` (see the `translation` payload comment).
    // Fall back the same way the storefront composables already do
    // (`description ?? excerpt`) so existing data in either column shows.
    setDescription(t?.description ?? t?.excerpt ?? '')
    setMetaTitle(t?.meta_title ?? '')
    setMetaDescription(t?.meta_description ?? '')
  }, [product, locale])

  useEffect(() => {
    if (isNew && !slugLocked && name) setSlug(slugify(name))
  }, [isNew, slugLocked, name])

  // A product the Buddy drafted: a new one fills the form at once; a change to this product waits until it has loaded, then
  // replaces the fields it names. The person reviews everything and saves.
  const [buddy, setBuddy] = useState<BuddyProductDraft | null>(null)
  const buddyPending = useBuddyPending()
  useEffect(() => {
    if (!isNew && !product) return
    const d = takeBuddyDraft((x) => x.kind === 'product' && (isNew ? x.mode === 'new' : x.mode === 'edit' && x.target_id === id))
    if (!d || d.kind !== 'product') return
    const p = d.data
    setBuddy(p)
    setName(p.name)
    // The description box is plain text, so the draft's simple HTML becomes paragraphs.
    if (p.description) setDescription(p.description.replace(/<\/(p|li|h2|h3)>/gi, '\n\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim())
    if (p.tags) setTags(p.tags)
    if (p.price !== undefined) setPrice(String(p.price))
    // The other tabs: whatever the Buddy could look up or fill (it never overwrites a field with nothing).
    if (p.compare_at_price !== undefined) setCompareAtPrice(String(p.compare_at_price))
    if (p.sku) setSku(p.sku)
    if (p.is_digital !== undefined) setIsDigital(p.is_digital)
    if (p.weight_grams !== undefined) setWeightGrams(String(p.weight_grams))
    if (p.meta_title) setMetaTitle(p.meta_title)
    if (p.meta_description) setMetaDescription(p.meta_description)
    if (p.category_id) setCategoryId(p.category_id)
    if (p.brand_id) setBrandId(p.brand_id)
    if (p.cover_image) { setCoverImage(p.cover_image); setImages(p.images ?? []) }
    announceApplied()
  }, [isNew, product, id, buddyPending])

  // BUG FIX: this was previously declared with the `return (` JSX block,
  // AFTER `doSave`'s useCallback below — but doSave's own dependency array
  // reads `hasVariants` directly (not just inside the callback body), so
  // that ordering was a genuine temporal-dead-zone violation ("Cannot
  // access 'hasVariants' before initialization" — this component crashed
  // on every render, not just an edge case). Moved above doSave so it's
  // initialized before anything reads it.
  const hasVariants = (product?.variants ?? []).some((v) => v.status !== 'archived')

  // ── Save (create or patch core product fields) ───────────────────────
  // `auto` = background autosave: it must NEVER upload pending local files to the
  // CDN — uploads only happen on an explicit Save draft / Publish.
  const doSave = useCallback(async (nextStatus?: ContentStatus, opts?: { auto?: boolean }) => {
    const auto = opts?.auto === true
    const effectiveStatus = nextStatus ?? status
    if (effectiveStatus === 'scheduled' && !scheduledAt) {
      setSaveError('Pick the date and time this product should go live, or choose another visibility.')
      return
    }
    if (isPublishedStatus(effectiveStatus)) {
      const priceNum = price ? Number(price) : 0
      if (!priceNum || priceNum <= 0) {
        setSaveError('Set a price before publishing — a product with no price would show as free on the storefront.')
        return
      }
    }

    // BUG FIX (QA-AUDIT-2026-08-05.md finding 2.3): the pricing/shipping
    // number inputs had no validation at all — a negative price, weight, or
    // dimension saved silently (in any status, not just on publish) and,
    // for weight/dimensions, flowed straight into the live Biteship
    // shipping-rate integration. This runs on every save, not just publish
    // — the backend's new `minimum: 0` schema (products.routes.ts) would
    // reject the request either way, but checking here first gives an
    // immediate, field-specific message instead of a generic 400. min={0}
    // on the inputs themselves (PricingForm/ShippingForm) is only a
    // browser-UI hint — typing or pasting a negative value still reaches
    // this code, so it's not a substitute for this check.
    const negativeFieldChecks: Array<[label: string, raw: string]> = [
      ['Price', price],
      ['Compare-at price', compareAtPrice],
      ['Weight', weightGrams],
      ['Length', lengthCm],
      ['Width', widthCm],
      ['Height', heightCm],
      ['Days to ship', daysToShip],
    ]
    const firstNegative = negativeFieldChecks.find(([, raw]) => raw !== '' && Number(raw) < 0)
    if (firstNegative) {
      setSaveError(`${firstNegative[0]} can't be negative.`)
      return
    }

    // BUG FIX (2026-08-26 — storefront showed "Rp145.000 ~~Rp145.000~~"):
    // Compare-at (strikethrough) price only makes sense as a discount
    // marker when it's higher than the real price. PricingForm shows this
    // inline as the user types; this is the actual save-time gate (and the
    // backend re-checks authoritatively — products.routes.ts).
    if (price !== '' && compareAtPrice !== '' && Number(compareAtPrice) <= Number(price)) {
      setSaveError('Compare-at (strikethrough) price must be higher than Price.')
      return
    }

    setIsSaving(true)
    setSaveError(null)
    try {
      const isLocal = (u: string | null | undefined) => !!u && u.startsWith('blob:')
      const hasLocalMedia = isLocal(coverImage) || images.some(isLocal) || isLocal(videoUrl)
      // Autosave with pending local files: skip the upload and leave the media
      // fields out of the payload (unchanged server-side) until the user submits.
      const skipMedia = auto && hasLocalMedia
      const resolvedCover = auto
        ? coverImage
        : (coverImage ? await draftMediaStore.resolveUrl(coverImage) : null)
      const resolvedImages = auto
        ? images
        : (images.length > 0 ? await draftMediaStore.resolveUrls(images) : [])
      const resolvedVideo = auto
        ? videoUrl
        : (videoUrl ? await draftMediaStore.resolveUrl(videoUrl) : null)
      // BUG FIX (2026-08-24, CMS/website image-mismatch audit): resolveUrl()
      // uploads the blob and REVOKES the blob: URL (URL.revokeObjectURL) —
      // but this local `coverImage`/`images` state was never updated to the
      // resolved CDN URL. Two real, user-visible failures resulted:
      //  1. The Cover Image / Gallery previews in this very wizard went
      //     broken (revoked blob: src, rendering as a generic broken-image
      //     icon) within ~2s of a successful save — right after autosave
      //     silently resolved and revoked the blob — even though the
      //     upload had actually succeeded and the CDN url was already
      //     correctly saved to the DB.
      //  2. Any LATER save (autosave on another field, or a manual
      //     re-save) called resolveUrl() again on that same now-stale
      //     blob: URL — its draft entry was already deleted, so
      //     resolveUrl() threw "Draft file not found. Please re-select the
      //     image." and silently blocked every subsequent autosave (not
      //     just image saves) until the page was reloaded.
      // Syncing state to the resolved CDN URL here fixes both: the preview
      // shows the real uploaded image, and future resolveUrl() calls see a
      // real https:// URL (not blob:) and pass it through unchanged.
      if (resolvedCover !== coverImage) setCoverImage(resolvedCover)
      if (JSON.stringify(resolvedImages) !== JSON.stringify(images)) setImages(resolvedImages)
      if (resolvedVideo !== videoUrl) setVideoUrl(resolvedVideo)
      const existingExtra = product?.extra && typeof product.extra === 'object' ? product.extra : undefined
      const nextExtra: Record<string, unknown> = existingExtra ? { ...existingExtra } : {}
      nextExtra.pre_order = preOrder
      nextExtra.days_to_ship = daysToShip !== '' ? Number(daysToShip) : undefined
      nextExtra.min_stock_alert = minStock !== '' ? Number(minStock) : null
      // "Tabel Ukuran" — has_size_guide gates display independently of
      // whether size_guide is populated (see SizingForm.tsx's comment), so a
      // merchant can toggle the chart off without losing a table they
      // already built: size_guide itself is only cleared (null) when there
      // are no columns to save, not whenever the checkbox is off.
      nextExtra.has_size_guide = hasSizeGuide
      nextExtra.size_guide = sizeGuideColumns.length > 0
        ? { columns: sizeGuideColumns, rows: sizeGuideRows }
        : null

      const payload = {
        // 2026-07-22 bug fix: this used to also send a top-level `name`
        // field — the `products` table has no `name` column at all (only
        // `product_translations.title`, sent below via `translation.title`).
        // Backend spreads everything except `translation` straight into the
        // Supabase insert/update, so Postgres/PostgREST rejected every
        // Add/Edit with "Could not find the 'name' column of 'products' in
        // the schema cache." Removed; `translation.title` already carries
        // the name correctly.
        slug,
        sku: sku.trim() || null,
        product_type: productType,
        sort_order: sortOrder !== '' ? Number(sortOrder) : 0,
        status: nextStatus ?? status,
        publish_at: (nextStatus ?? status) === 'scheduled' ? scheduledAt : null,
        tags,
        category_id: categoryId,
        brand_id: brandId,
        ...(skipMedia
          ? {}
          : { cover_image: resolvedCover, images: resolvedImages, video_url: resolvedVideo }),
        price: price !== '' ? Number(price) : undefined,
        compare_at_price: compareAtPrice !== '' ? Number(compareAtPrice) : undefined,
        // Clearing the field must clear the stored cost, so empty is null here, not left out.
        cost_price: costPrice !== '' ? Number(costPrice) : null,
        is_featured: isFeatured,
        extra: nextExtra,
        is_digital: isDigital,
        digital_file_url: isDigital ? (digitalFileUrl || null) : null,
        weight_grams: weightGrams !== '' ? Number(weightGrams) : undefined,
        length_cm: lengthCm !== '' ? Number(lengthCm) : undefined,
        width_cm: widthCm !== '' ? Number(widthCm) : undefined,
        height_cm: heightCm !== '' ? Number(heightCm) : undefined,
        biteship_category: biteshipCategory || undefined,
        // 2026-07-25 bug fix (QA audit, Critical #1, related finding): the
        // backend's translation upsert writes `description: t.description`
        // (products.routes.ts:489,531) — sending `excerpt` here meant that
        // key was always absent from the upsert body and the description
        // never actually persisted, independent of the name-blanking bug
        // above. `title` stays as-is; the backend intentionally maps it to
        // the `name` column.
        translation: { locale, title: name, description },
      }

      let savedProductId = productId
      if (!savedProductId) {
        if (!activeSite?.id) throw new Error('No active site selected')
        if (!name.trim()) throw new Error('Product name is required')
        if (!slug.trim()) throw new Error('Slug is required')
        const created = await productsService.create({ ...payload, site_id: activeSite.id })
        savedProductId = created.id
        setProductId(created.id)
        void queryClient.invalidateQueries({ queryKey: ['products', activeSite?.id] })
        markSaved()
        navigate(`/products/${created.id}/edit`, { replace: true })
      } else {
        await productsService.update(savedProductId, payload)
        void queryClient.invalidateQueries({ queryKey: ['products', activeSite?.id, savedProductId] })
        void queryClient.invalidateQueries({ queryKey: ['products', activeSite?.id] })
      }

      if (savedProductId && !hasVariants) {
        await productInventoryService.set(savedProductId, Number(inventoryQuantity) || 0, inventoryTrackStock)
      }

      if (savedProductId) {
        await productsService.upsertTranslation(savedProductId, locale, { meta_title: metaTitle, meta_description: metaDescription })
      }

      setLastSaved(formatTime(new Date()))
      markSaved()
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save product')
    } finally {
      setIsSaving(false)
    }
  }, [
    productId, activeSite, name, slug, sku, productType, sortOrder, status, scheduledAt, tags, categoryId, brandId,
    coverImage, images, videoUrl, price, compareAtPrice, costPrice, isFeatured, preOrder, daysToShip,
    isDigital, digitalFileUrl, weightGrams, lengthCm, widthCm, heightCm, biteshipCategory,
    description, minStock, inventoryQuantity, inventoryTrackStock, hasVariants, product?.extra, navigate, queryClient,
    metaTitle, metaDescription, locale, hasSizeGuide, sizeGuideColumns, sizeGuideRows, markSaved,
  ])

  // ── Autosave (EDIT mode only, 2s debounce) — same pattern as the old
  // SimpleContentEditorPage / EditorShell. Skipped until the product exists. ──
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!productId || !hasHydrated.current || isSaving) return
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    autosaveTimer.current = setTimeout(() => { void doSave(undefined, { auto: true }) }, 2_000)
    return () => { if (autosaveTimer.current) clearTimeout(autosaveTimer.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, slug, sku, description, tags, categoryId, brandId, coverImage, images, videoUrl, price, compareAtPrice, costPrice, isFeatured, preOrder, daysToShip, isDigital, digitalFileUrl, weightGrams, lengthCm, widthCm, heightCm, biteshipCategory, sortOrder, minStock, inventoryQuantity, inventoryTrackStock, hasSizeGuide, sizeGuideColumns, sizeGuideRows])

  // Real "not found" state instead of silently rendering a blank wizard —
  // see the useQuery comment above for why this matters.
  if (!isNew && productLoading) {
    return (
      <div className="p-8 text-center font-body text-sm text-[var(--text-muted)]">
        Loading product…
      </div>
    )
  }
  if (!isNew && (productError || (!productLoading && !product))) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="font-body text-sm text-[var(--s-danger)]">
          This product couldn't be found — it may have been deleted, or this link is out of date.
        </p>
        <button
          type="button"
          className="cms-btn cms-btn-secondary cms-btn-sm"
          onClick={() => navigate('/products')}
        >
          Back to Products
        </button>
      </div>
    )
  }

  return (
    <>
    {unsavedDialog}
    <ContentEditorLayout
      title={isNew ? 'New Product' : name || 'Edit Product'}
      subtitle={`Products${name ? ` / ${name}` : ''}`}
      onBack={() => navigate('/products')}
      headerExtra={productId ? <LocaleSwitcher value={locale} onChange={handleLocaleChange} /> : undefined}
      sidebarContent={
        <PublishCard
          status={status}
          onStatusChange={setStatus}
          scheduledAt={scheduledAt}
          onScheduledAtChange={setScheduledAt}
          onSave={() => void doSave()}
          onCancel={() => navigate('/products')}
          isSaving={isSaving}
          lastSaved={lastSaved}
        />
      }
    >
      {saveError && (
        <div className="cms-card py-2.5 px-4 mb-3.5 text-[var(--s-danger)] text-sm" role="alert">{saveError}</div>
      )}

      {buddy && (
        <div className="cms-card p-4 mb-3.5 font-body text-sm text-[var(--text-primary)]" role="status">
          <div className="flex items-start justify-between gap-3">
            <p className="m-0 font-semibold">Drafted by the helper: check every field, then save.</p>
            <button type="button" aria-label="Dismiss" onClick={() => setBuddy(null)} className="bg-transparent border-0 cursor-pointer text-[var(--text-muted)]">Close</button>
          </div>
          {!!buddy.variants?.length && <p className="m-0 mt-2">Suggested variants (add them in the Variants step after you save): {buddy.variants.map((v) => `${v.name}${v.price !== undefined ? ` (${v.price})` : ''}`).join(', ')}</p>}
          {!!buddy.related_services?.length && <p className="m-0 mt-1">Related services to link after you save: {buddy.related_services.join(', ')}</p>}
        </div>
      )}

      <WizardShell steps={STEPS} activeStepId={activeStep} onStepChange={setActiveStep}>
        {activeStep === 'information' && (
          <div className="space-y-4">
            <ProductInformationForm
              values={{ name, sku, description, productType, tags }}
              categoryId={categoryId}
              brandId={brandId}
              onChange={(key, value) => {
                if (key === 'name') setName(value as string)
                if (key === 'sku') setSku(value as string)
                if (key === 'description') setDescription(value as string)
                if (key === 'productType') setProductType(value as ProductType)
                if (key === 'tags') setTags(value as string[])
              }}
            />
            {/* 2026-07-22 (user request): moved out of the Variants step —
                Inventory belongs with the product's basic info, not buried
                behind the variant matrix. For no-variant products this is
                the only place stock lives; for variant products it already
                self-collapses to a "tracked per-variant" note (see
                InventoryEditor's hasVariants branch, unchanged). */}
            <InventoryEditor
              productId={productId}
              hasVariants={hasVariants}
              sortOrder={sortOrder}
              onSortOrderChange={setSortOrder}
              quantity={inventoryQuantity}
              onQuantityChange={setInventoryQuantity}
              trackStock={inventoryTrackStock}
              onTrackStockChange={setInventoryTrackStock}
              minStock={minStock}
              onMinStockChange={setMinStock}
            />
            {/* Related services belong with the product's basic info, so they show on this step only. */}
            {productId
              ? <OfferingPanel productId={productId} />
              : <p className="font-body text-xs text-[var(--text-muted)]">Save the product first to link related services.</p>}
          </div>
        )}

        {activeStep === 'category' && (
          <div className="space-y-4">
            <div className="cms-card p-5 space-y-1.5">
              <p className="cms-label">Category</p>
              <CategorySelector
                id="product-category-combobox"
                value={categoryId}
                onChange={(cid) => {
                  const categoryChanged = cid !== categoryId
                  setCategoryId(cid)
                  if (categoryChanged) setBrandId(null)
                }}
              />
            </div>
            <div className="cms-card p-5 space-y-1.5">
              <p className="cms-label">Brand</p>
              <BrandSelector id="product-brand-combobox" value={brandId} categoryId={categoryId} onChange={setBrandId} />
            </div>
            {/* 2026-08-27 (collections-audit-2026-08-27.md Phase D): links
                this product into Product Collections from the product's own
                form — the mirror of the collection-side picker
                (CollectionItemsPanel). Disabled until the product has been
                saved once (collection_items.item_id has nothing to point at
                before that). */}
            <div className="cms-card p-5 space-y-1.5">
              <p className="cms-label">Collections</p>
              <CollectionMultiSelect itemId={productId} siteId={activeSite?.id ?? null} />
            </div>
            {/* 2026-09-08 (user request: "when i add or edit products any
                section for add to campaign like this section but for list
                campaign") — direct sibling of the Collections picker above:
                links this product into Campaigns from the product's own
                form, the mirror of the campaign-side picker
                (CampaignItemsPanel). Same disabled-until-saved-once
                behavior as Collections. */}
            <div className="cms-card p-5 space-y-1.5">
              <p className="cms-label">Campaigns</p>
              <CampaignMultiSelect itemId={productId} siteId={activeSite?.id ?? null} />
            </div>
          </div>
        )}

        {activeStep === 'attributes' && (
          <DynamicAttributeForm productId={productId} categoryId={categoryId} />
        )}

        {activeStep === 'media' && (
          <ProductMediaUploader
            coverImage={coverImage}
            images={images}
            videoUrl={videoUrl}
            onCoverImageChange={setCoverImage}
            onImagesChange={setImages}
            onVideoUrlChange={setVideoUrl}
            siteId={activeSite?.id}
          />
        )}

        {activeStep === 'variants' && (
          <div className="space-y-4">
            <VariantsCard
              productId={productId}
              disabled={!productId}
              product={product}
              skuPrefix={slug.toUpperCase()}
              categoryId={categoryId}
              brandId={brandId}
              productName={name}
              onSynced={() => void queryClient.invalidateQueries({ queryKey: ['products', activeSite?.id, productId] })}
            />
          </div>
        )}

        {activeStep === 'sizing' && (
          <SizingForm
            values={{ hasSizeGuide, columns: sizeGuideColumns, rows: sizeGuideRows }}
            onChange={(key, value) => {
              if (key === 'hasSizeGuide') setHasSizeGuide(value as boolean)
              if (key === 'columns') setSizeGuideColumns(value as SizeGuideColumn[])
              if (key === 'rows') setSizeGuideRows(value as SizeGuideRow[])
            }}
          />
        )}

        {activeStep === 'pricing' && (
          <div className="space-y-4">
            <PricingForm
              values={{ price, compareAtPrice, costPrice, currency: 'IDR', isFeatured, preOrder, daysToShip }}
              onChange={(key, value) => {
                if (key === 'price') setPrice(value as string)
                if (key === 'compareAtPrice') setCompareAtPrice(value as string)
                if (key === 'costPrice') setCostPrice(value as string)
                if (key === 'isFeatured') setIsFeatured(value as boolean)
                if (key === 'preOrder') setPreOrder(value as boolean)
                if (key === 'daysToShip') setDaysToShip(value as string)
              }}
            />
            <ProductPromotionsCard productId={productId} siteId={activeSite?.id} />
          </div>
        )}

        {activeStep === 'shipping' && (
          <ShippingForm
            values={{ isDigital, digitalFileUrl, weightGrams, lengthCm, widthCm, heightCm, biteshipCategory }}
            onChange={(key, value) => {
              if (key === 'isDigital') setIsDigital(value as boolean)
              if (key === 'digitalFileUrl') setDigitalFileUrl(value as string)
              if (key === 'weightGrams') setWeightGrams(value as string)
              if (key === 'lengthCm') setLengthCm(value as string)
              if (key === 'widthCm') setWidthCm(value as string)
              if (key === 'heightCm') setHeightCm(value as string)
              if (key === 'biteshipCategory') setBiteshipCategory(value as string)
            }}
          />
        )}

        {activeStep === 'seo' && (
          <SeoForm
            productId={productId}
            metaTitle={metaTitle}
            onMetaTitleChange={setMetaTitle}
            metaDescription={metaDescription}
            onMetaDescriptionChange={setMetaDescription}
          />
        )}
      </WizardShell>
    </ContentEditorLayout>
    </>
  )
}
