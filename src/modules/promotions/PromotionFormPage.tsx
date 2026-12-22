// apps/cms/src/modules/promotions/PromotionFormPage.tsx
//
// Bespoke create/edit form for `promotions` — deliberately NOT built on
// SimpleContentEditorPage (apps/cms/src/modules/editor/SimpleContentEditorPage.tsx).
// That editor is shaped around the content_items/translatable title-excerpt-body
// model (stories, journal, gallery, services, destinations, products,
// collections, campaigns) — promotions are structured business-rule rows
// (discount_type, discount_value, dates, usage limits), not translatable
// content, and don't fit that shape. Confirmed by reading the editor's own
// file header before deciding to build a dedicated form instead of
// extending it (dev-spec-promo-cms-ordermgmt-campaignfix-2026-07-15.md,
// Open Question #3).
//
// Routes: /promotions/new (create), /promotions/:id/edit (edit) — see
// apps/cms/src/app/router.tsx.
import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useForm, Controller, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useQuery, useQueries, useMutation, useQueryClient } from '@tanstack/react-query'
import { Save, Loader2 } from 'lucide-react'
import { FIELD_LIMITS, Select, MultiSelect, type MultiSelectPrimitiveOption } from '@litostudio/ui-cms'
import { useWebsiteStore, useUnsavedChangesGuard } from '@litostudio/ui-cms'
import { promotionsService, productsService, collectionsService } from '@/services/content.service'
import { Switch } from '@/components/atoms/Switch'
import { StepUpConfirmDialog } from '@/components/StepUpConfirmDialog'
// CMS-009 (FIND-044): converge onto the shared editor chrome (sticky
// header + back button + two-column body) — see the render section below.
import { ContentEditorLayout } from '@/components/organisms/ContentEditorLayout'
import { isoToLocalInput } from '@/lib/utils'

const promotionSchema = z.object({
  type: z.enum(['coupon', 'campaign', 'promo']),
  code: z.string().max(FIELD_LIMITS.PROMO_CODE, `Max ${FIELD_LIMITS.PROMO_CODE} characters`).optional().or(z.literal('')),
  name: z.string().min(1, 'Name is required').max(FIELD_LIMITS.CATEGORY_NAME, `Max ${FIELD_LIMITS.CATEGORY_NAME} characters`),
  description: z.string().max(FIELD_LIMITS.EXCERPT, `Max ${FIELD_LIMITS.EXCERPT} characters`).optional().or(z.literal('')),
  discount_type: z.enum(['percentage', 'fixed_amount']),
  discount_value: z.coerce.number().min(0, 'Must be 0 or greater'),
  max_discount_amount: z.coerce.number().min(0).optional().or(z.literal('')),
  min_order_amount: z.coerce.number().min(0).optional(),
  min_distinct_products: z.coerce.number().int().min(0).optional(),
  usage_limit_total: z.coerce.number().int().min(1).optional().or(z.literal('')),
  usage_limit_per_customer: z.coerce.number().int().min(1).optional().or(z.literal('')),
  applies_to: z.enum(['all', 'specific_products', 'specific_collections']),
  status: z.enum(['draft', 'active', 'paused', 'expired', 'archived']),
  stackable: z.boolean(),
  starts_at: z.string().optional().or(z.literal('')),
  ends_at: z.string().optional().or(z.literal('')),
  // Org-wide (site_id -> null on save) — 2026-07-15, Workstream E. Only
  // creatable from tenant CMS, never from cms-superadmin (2026-07-15 grill-
  // me decision) — this form is tenant-only, so no extra gating needed here.
  applies_to_all_sites: z.boolean(),
}).refine((v) => v.type !== 'coupon' || !!v.code, {
  message: 'Coupon-type promotions require a code',
  path: ['code'],
}).refine((v) => !v.applies_to_all_sites || v.applies_to === 'all', {
  message: 'Org-wide promotions can only use "All products" scope',
  path: ['applies_to'],
})

type FormValues = z.infer<typeof promotionSchema>

const DEFAULT_VALUES: FormValues = {
  type: 'coupon',
  code: '',
  name: '',
  description: '',
  discount_type: 'percentage',
  discount_value: 0,
  max_discount_amount: '',
  min_order_amount: 0,
  min_distinct_products: 0,
  usage_limit_total: '',
  usage_limit_per_customer: '',
  applies_to: 'all',
  status: 'draft',
  stackable: false,
  starts_at: '',
  ends_at: '',
  applies_to_all_sites: false,
}

function localInputToIso(value: string): string | undefined {
  if (!value) return undefined
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

// ── Scope picker (products or collections) ─────────────────────────────────
// CMS-FORM-STANDARDIZATION-2026-09-08: refactored off a bespoke checkbox
// list onto the shared MultiSelect (@litostudio/ui-cms) — same searchable,
// thumbnailed picker standard now used by CollectionItemsPanel/
// CampaignItemsPanel (via Combobox) and CollectionMultiSelect (via this
// same MultiSelect). Kept the parent's existing Set<string>-based state and
// batched-to-Save diffing (promotionsService.addScope/removeScope only run
// on submit, unlike Collections'/Campaigns' immediate-POST panels) —
// Promotions scopes only make sense once the promotion row exists, and
// rewriting that save-time reconciliation was explicitly out of scope for
// this pass (only the picker UI was asked to be standardized).
interface ScopeEntity { id: string; name?: string; slug: string; cover_image?: string | null }

function ScopePicker({
  siteId, kind, selectedIds, onChange,
}: {
  siteId: string
  kind: 'specific_products' | 'specific_collections'
  selectedIds: Set<string>
  onChange: (ids: Set<string>) => void
}) {
  const [search, setSearch] = useState('')
  const selectedIdsArray = useMemo(() => [...selectedIds], [selectedIds])

  // Branched explicitly (rather than a ternary-selected `service` variable)
  // because Product and Collection are structurally different result types —
  // TS can't unify a single queryFn's return type across both service calls
  // when the service itself is chosen dynamically. Annotating each branch's
  // return against the same narrow shape (id/name/slug/cover_image only,
  // which both Product and Collection satisfy) resolves it without an `any`
  // cast.
  const { data, isFetching } = useQuery({
    queryKey: ['promotion-scope-options', kind, siteId, search],
    queryFn: async (): Promise<{ data: ScopeEntity[] }> => {
      if (kind === 'specific_products') {
        return productsService.getList({ site_id: siteId, search: search || undefined, page: 1, limit: 50 })
      }
      return collectionsService.getList({ site_id: siteId, search: search || undefined, page: 1, limit: 50 })
    },
    enabled: !!siteId,
    staleTime: 30 * 1000,
  })

  // MultiSelect renders chips purely from `options` — an already-selected id
  // that falls outside the current search page would otherwise vanish from
  // the chip row (its id would still be in `value`, just unrenderable).
  // Resolve every selected id to its own entity directly, same gap
  // CollectionMultiSelect's `current` query closes for its use case — one
  // getById per selected id since neither service exposes a batch lookup;
  // acceptable at the size a promotion's scope realistically reaches.
  const selectedEntityQueries = useQueries({
    queries: selectedIdsArray.map((eid) => ({
      queryKey: ['promotion-scope-entity', kind, eid],
      queryFn: (): Promise<ScopeEntity> =>
        kind === 'specific_products' ? productsService.getById(eid) : collectionsService.getById(eid),
      staleTime: 5 * 60 * 1000,
    })),
  })

  function toOption(e: ScopeEntity): MultiSelectPrimitiveOption {
    return {
      value: e.id,
      label: e.name ?? e.slug,
      ...(e.cover_image ? { avatar: <img src={e.cover_image} alt="" className="h-6 w-6 rounded object-cover" /> } : {}),
    }
  }

  // Recomputed on every render rather than memoized — a promotion's scope
  // list is small (dozens at most), so this isn't a hot path, and deriving
  // a stable memo key across `data` + N independent useQueries results
  // isn't worth the fragility.
  const options: MultiSelectPrimitiveOption[] = (() => {
    const byId = new Map<string, MultiSelectPrimitiveOption>()
    // Selected entities first, so a selected id always resolves to a real
    // chip even when the search box is empty or on a different page.
    selectedIdsArray.forEach((eid, i) => {
      const entity = selectedEntityQueries[i]?.data
      byId.set(eid, entity
        ? toOption(entity)
        : { value: eid, label: selectedEntityQueries[i]?.isLoading ? 'Loading…' : `(deleted ${eid.slice(0, 8)})` })
    })
    for (const e of data?.data ?? []) if (!byId.has(e.id)) byId.set(e.id, toOption(e))
    return [...byId.values()]
  })()

  return (
    <div className="cms-card p-4">
      <MultiSelect
        value={selectedIdsArray}
        onChange={(ids) => onChange(new Set(ids))}
        onSearchChange={setSearch}
        options={options}
        loading={isFetching}
        placeholder={kind === 'specific_products' ? 'Search products…' : 'Search collections…'}
      />
      <p className="font-body text-xs text-[var(--text-muted)] mt-2">
        {selectedIds.size} selected
      </p>
    </div>
  )
}

export default function PromotionFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = !!id
  const navigate = useNavigate()
  const { activeSite } = useWebsiteStore()
  const qc = useQueryClient()

  const { data: existing, isLoading: loadingExisting } = useQuery({
    queryKey: ['promotion', id],
    queryFn: () => promotionsService.getById(id!),
    enabled: isEdit,
  })

  const { register, handleSubmit, control, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<FormValues>({
    // zod 4: z.coerce fields have an `unknown` input type, so the resolver is typed by hand.
    resolver: zodResolver(promotionSchema) as unknown as Resolver<FormValues>,
    defaultValues: DEFAULT_VALUES,
    mode: 'onBlur',
  })

  useEffect(() => {
    if (existing) {
      reset({
        type: existing.type,
        code: existing.code ?? '',
        name: existing.name,
        description: existing.description ?? '',
        discount_type: existing.discount_type,
        discount_value: existing.discount_value,
        max_discount_amount: existing.max_discount_amount ?? '',
        min_order_amount: existing.min_order_amount ?? 0,
        min_distinct_products: existing.min_distinct_products ?? 0,
        usage_limit_total: existing.usage_limit_total ?? '',
        usage_limit_per_customer: existing.usage_limit_per_customer ?? '',
        applies_to: existing.applies_to,
        status: existing.status,
        stackable: existing.stackable,
        starts_at: isoToLocalInput(existing.starts_at),
        ends_at: isoToLocalInput(existing.ends_at),
        applies_to_all_sites: existing.site_id === null,
      })
    }
  }, [existing, reset])

  const appliesTo = watch('applies_to')
  const appliesToAllSites = watch('applies_to_all_sites')

  // ── Scope selection state ─────────────────────────────────────────────────
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set())
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (existing?.scopes) {
      setSelectedProductIds(new Set(existing.scopes.filter((s) => s.product_id).map((s) => s.product_id!)))
      setSelectedCollectionIds(new Set(existing.scopes.filter((s) => s.collection_id).map((s) => s.collection_id!)))
    }
  }, [existing])

  const [saveError, setSaveError] = useState<string | null>(null)

  // Asks before leaving with edits that were not saved.
  const formValues = watch()
  const { dialog: unsavedDialog, markSaved } = useUnsavedChangesGuard(
    { formValues, products: [...selectedProductIds].sort(), collections: [...selectedCollectionIds].sort() },
    { ready: !isEdit || !!existing },
  )

  const saveMutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        // Org-wide (2026-07-15, Workstream E): omitting site_id — sending
        // null explicitly — tells the backend to apply this promotion to
        // every site in the org instead of just activeSite. Backend also
        // enforces applies_to==='all' for these, mirrored by the form's own
        // zod .refine() above so the error surfaces before the request.
        site_id: values.applies_to_all_sites ? null : activeSite!.id,
        type: values.type,
        code: values.code ? values.code.trim() : undefined,
        name: values.name,
        description: values.description || undefined,
        discount_type: values.discount_type,
        discount_value: Number(values.discount_value),
        max_discount_amount: values.max_discount_amount === '' ? undefined : Number(values.max_discount_amount),
        min_order_amount: values.min_order_amount ?? 0,
        min_distinct_products: values.min_distinct_products ?? 0,
        usage_limit_total: values.usage_limit_total === '' ? undefined : Number(values.usage_limit_total),
        usage_limit_per_customer: values.usage_limit_per_customer === '' ? undefined : Number(values.usage_limit_per_customer),
        applies_to: values.applies_to,
        status: values.status,
        stackable: values.stackable,
        starts_at: localInputToIso(values.starts_at ?? ''),
        ends_at: localInputToIso(values.ends_at ?? ''),
      }

      const saved = isEdit
        ? await promotionsService.update(id!, payload)
        : await promotionsService.create(payload)

      // Scopes only make sense once the promotion row exists (scope rows
      // FK to promotion_id) — reconcile after create/update by diffing
      // against whatever scopes already existed (empty set on create).
      if (values.applies_to !== 'all') {
        const previousProductIds = new Set((existing?.scopes ?? []).filter((s) => s.product_id).map((s) => s.product_id!))
        const previousCollectionIds = new Set((existing?.scopes ?? []).filter((s) => s.collection_id).map((s) => s.collection_id!))
        const previousScopeByEntity = new Map((existing?.scopes ?? []).map((s) => [s.product_id ?? s.collection_id!, s.id]))

        const wantedIds = values.applies_to === 'specific_products' ? selectedProductIds : selectedCollectionIds
        const previousIds = values.applies_to === 'specific_products' ? previousProductIds : previousCollectionIds

        const toAdd = [...wantedIds].filter((eid) => !previousIds.has(eid))
        const toRemove = [...previousIds].filter((eid) => !wantedIds.has(eid))

        await Promise.all([
          ...toAdd.map((eid) => promotionsService.addScope(saved.id, values.applies_to === 'specific_products' ? { product_id: eid } : { collection_id: eid })),
          ...toRemove.map((eid) => {
            const scopeId = previousScopeByEntity.get(eid)
            return scopeId ? promotionsService.removeScope(saved.id, scopeId) : Promise.resolve()
          }),
        ])
      }

      return saved
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['promotions', activeSite?.id] })
      markSaved()
      navigate('/promotions')
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Failed to save promotion'
      setSaveError(message)
    },
  })

  // Step-up gate — dev-spec-promo-tier1-display-multisite-mfa-2026-07-15.md,
  // Workstream H, Requirement #11. Gated whenever the SAVED state would be
  // active and/or org-wide, not just on the transition into that state —
  // simpler to reason about than diffing against the previous value, and
  // consistent with the spec's framing ("setting a promotion's status to
  // active, setting org-wide scope" as states this form can produce, not
  // deltas from a prior save).
  const [pendingValues, setPendingValues] = useState<FormValues | null>(null)
  const needsStepUp = (values: FormValues) => values.status === 'active' || values.applies_to_all_sites

  function onSubmit(values: FormValues) {
    setSaveError(null)
    if (needsStepUp(values)) {
      setPendingValues(values)
      return
    }
    saveMutation.mutate(values)
  }

  if (isEdit && loadingExisting) {
    return (
      <div className="p-8 flex items-center gap-2 text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    )
  }

  // CMS-009 (FIND-044): converged onto the shared ContentEditorLayout chrome
  // (sticky header + back button + two-column body) used by Collections and
  // every other content editor, instead of this page's previous bespoke
  // max-w-3xl single-column layout with its own inline back-link/h1 and a
  // bottom Save/Cancel row. The Status field — previously buried inline amid
  // the discount-configuration fields — now lives in a dedicated sidebar
  // "Publish" card, modeled on PublishCard.tsx's visual pattern (header +
  // status control + action button) but NOT that component itself: Promotions'
  // status vocabulary (draft/active/paused/expired/archived) is a genuinely
  // different lifecycle from content's Draft/Published pair and must not be
  // collapsed into ContentStatus/PublishCard, per this task's own scope note.
  // Every field, validation rule, and business-logic behavior (step-up
  // confirmation, stacking toggle, scoping, org-wide gating) is unchanged —
  // this is a layout/chrome convergence only, not a functional rewrite. The
  // <form> wraps the whole ContentEditorLayout so the sidebar's submit button
  // still triggers the same handleSubmit(onSubmit) as before.
  return (
    <>
    {unsavedDialog}
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="h-full">
      <ContentEditorLayout
        title={isEdit ? 'Edit Promotion' : 'New Promotion'}
        subtitle={isEdit ? `Promotions › ${watch('name') || id}` : 'Promotions › New'}
        onBack={() => navigate('/promotions')}
        sidebarContent={
          <>
            <div className="cms-card p-4 space-y-3">
              <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Publish</h3>
              <div className="space-y-1.5">
                <label className="cms-label">Status</label>
                <Controller
                  name="status"
                  control={control}
                  render={({ field }) => (
                    <Select
                      className="w-full"
                      value={field.value}
                      onChange={field.onChange}
                      onBlur={field.onBlur}
                      disabled={isSubmitting || saveMutation.isPending}
                      options={[
                        { value: 'draft', label: 'Draft (not visible to customers)' },
                        { value: 'active', label: 'Active' },
                        { value: 'paused', label: 'Paused' },
                        { value: 'expired', label: 'Expired' },
                        { value: 'archived', label: 'Archived' },
                      ]}
                    />
                  )}
                />
              </div>
              <div className="space-y-1.5">
                <label className="cms-label">Starts (optional)</label>
                <input type="datetime-local" {...register('starts_at')} className="cms-input h-9 text-sm w-full" />
              </div>
              <div className="space-y-1.5">
                <label className="cms-label">Ends (optional)</label>
                <input type="datetime-local" {...register('ends_at')} className="cms-input h-9 text-sm w-full" />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="font-body text-xs text-[var(--text-primary)]">Apply to all sites in this organization</span>
                <Controller
                  name="applies_to_all_sites"
                  control={control}
                  render={({ field }) => (
                    <Switch
                      checked={field.value}
                      onChange={(checked) => {
                        field.onChange(checked)
                        if (checked) setValue('applies_to', 'all')
                      }}
                    />
                  )}
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting || saveMutation.isPending}
                className="cms-btn cms-btn-primary w-full justify-center"
              >
                <Save size={14} /> {saveMutation.isPending ? 'Saving…' : 'Save promotion'}
              </button>
              {saveError && <p className="font-body text-xs text-[var(--s-danger)]" role="alert">{saveError}</p>}
            </div>
          </>
        }
      >
        <div className="cms-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="cms-label">Type</label>
            <Controller
              name="type"
              control={control}
              render={({ field }) => (
                <Select
                  className="w-full"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={[
                    { value: 'coupon', label: 'Coupon (customer enters a code)' },
                    { value: 'campaign', label: 'Campaign (auto-applied, no code)' },
                    { value: 'promo', label: 'Promo' },
                  ]}
                />
              )}
            />
          </div>
          <div>
            <label className="cms-label">Code {watch('type') !== 'coupon' && '(optional)'}</label>
            <input
              {...register('code')}
              maxLength={FIELD_LIMITS.PROMO_CODE}
              className="cms-input h-9 text-sm w-full uppercase"
              placeholder="WELCOME10"
              aria-invalid={!!errors.code}
            />
            {errors.code && <p className="mt-1 text-[11px] text-[var(--s-danger)]" role="alert">{errors.code.message}</p>}
          </div>
          <div className="md:col-span-2">
            <label className="cms-label">Name</label>
            <input
              {...register('name')}
              maxLength={FIELD_LIMITS.CATEGORY_NAME}
              className="cms-input h-9 text-sm w-full"
              placeholder="Welcome 10% Off"
              aria-invalid={!!errors.name}
            />
            {errors.name && <p className="mt-1 text-[11px] text-[var(--s-danger)]" role="alert">{errors.name.message}</p>}
          </div>
          <div className="md:col-span-2">
            <label className="cms-label">Description</label>
            <textarea
              {...register('description')}
              maxLength={FIELD_LIMITS.EXCERPT}
              rows={2}
              className="cms-input text-sm w-full"
              placeholder="Shown to customers where applicable"
            />
          </div>
        </div>

        <div className="cms-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="cms-label">Discount type</label>
            <Controller
              name="discount_type"
              control={control}
              render={({ field }) => (
                <Select
                  className="w-full"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={[
                    { value: 'percentage', label: 'Percentage (%)' },
                    { value: 'fixed_amount', label: 'Fixed amount (Rp)' },
                  ]}
                />
              )}
            />
          </div>
          <div>
            <label className="cms-label">Discount value</label>
            <input
              type="number" step="0.01" min={0}
              {...register('discount_value')}
              className="cms-input h-9 text-sm w-full"
              aria-invalid={!!errors.discount_value}
              placeholder="e.g. 10"
            />
            {errors.discount_value && <p className="mt-1 text-[11px] text-[var(--s-danger)]" role="alert">{errors.discount_value.message}</p>}
          </div>
          <div>
            <label className="cms-label">Max discount cap (Rp, optional)</label>
            <input type="number" step="1" min={0} {...register('max_discount_amount')} className="cms-input h-9 text-sm w-full" placeholder="Only relevant for percentage" />
          </div>
          <div>
            <label className="cms-label">Minimum order amount (Rp)</label>
            <input type="number" step="1" min={0} {...register('min_order_amount')} className="cms-input h-9 text-sm w-full" placeholder="0 = no minimum" />
          </div>
          <div>
            <label className="cms-label">Minimum distinct products (optional)</label>
            <input type="number" step="1" min={0} {...register('min_distinct_products')} className="cms-input h-9 text-sm w-full" placeholder="0 = no minimum" />
            <p className="font-body text-[11px] text-[var(--text-muted)] mt-1">
              Counts different products in the cart, not total quantity — 3× the same product doesn't satisfy "min 2".
            </p>
          </div>
          <div>
            <label className="cms-label">Total usage limit (optional)</label>
            <input type="number" step="1" min={1} {...register('usage_limit_total')} className="cms-input h-9 text-sm w-full" placeholder="Unlimited" />
          </div>
          <div>
            <label className="cms-label">Per-customer usage limit (optional)</label>
            <input type="number" step="1" min={1} {...register('usage_limit_per_customer')} className="cms-input h-9 text-sm w-full" placeholder="Unlimited" />
          </div>
          <div className="md:col-span-2">
            <Controller
              name="stackable"
              control={control}
              render={({ field }) => (
                <Switch checked={field.value} onChange={field.onChange} label="Stackable with other promotions" />
              )}
            />
          </div>
        </div>

        <div className="cms-card p-5">
          <label className="cms-label mb-2 block">Applies to</label>
          <Controller
            name="applies_to"
            control={control}
            render={({ field }) => (
              <Select
                className="w-full mb-1"
                disabled={appliesToAllSites}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={[
                  { value: 'all', label: 'All products' },
                  { value: 'specific_products', label: 'Specific products' },
                  { value: 'specific_collections', label: 'Specific collections' },
                ]}
              />
            )}
          />
          {appliesToAllSites && (
            <p className="font-body text-[11px] text-[var(--text-muted)] mb-4">
              Org-wide promotions can only target all products — a product belongs to exactly one site, so per-product/collection scoping isn't meaningful across multiple sites.
            </p>
          )}
          {errors.applies_to && <p className="mb-4 text-[11px] text-[var(--s-danger)]" role="alert">{errors.applies_to.message}</p>}

          {!appliesToAllSites && appliesTo === 'specific_products' && activeSite && (
            <ScopePicker siteId={activeSite.id} kind="specific_products" selectedIds={selectedProductIds} onChange={setSelectedProductIds} />
          )}
          {!appliesToAllSites && appliesTo === 'specific_collections' && activeSite && (
            <ScopePicker siteId={activeSite.id} kind="specific_collections" selectedIds={selectedCollectionIds} onChange={setSelectedCollectionIds} />
          )}
        </div>
      </ContentEditorLayout>

      <StepUpConfirmDialog
        open={pendingValues !== null}
        onClose={() => setPendingValues(null)}
        title={
          pendingValues?.status === 'active' && pendingValues.applies_to_all_sites
            ? 'Activate this promotion for all sites?'
            : pendingValues?.status === 'active'
              ? 'Activate this promotion?'
              : 'Apply this promotion to all sites?'
        }
        description={
          pendingValues?.status === 'active' && pendingValues.applies_to_all_sites
            ? 'This will make the promotion live and apply it to every site in your organization immediately. Confirm with your authenticator app.'
            : pendingValues?.status === 'active'
              ? 'This will make the promotion live immediately. Confirm with your authenticator app.'
              : 'This will apply the promotion to every site in your organization. Confirm with your authenticator app.'
        }
        onConfirmed={() => {
          if (pendingValues) saveMutation.mutate(pendingValues)
        }}
      />
    </form>
    </>
  )
}
