import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Save, Search, Share2, Twitter, Globe, CheckCircle, AlertCircle } from 'lucide-react'
import {
  AppImage, Button, FormSkeleton, FIELD_LIMITS,
  FormInput, FormTextarea, FormSelect, FormCheckbox, type SelectOption,
  optionalWebsiteUrlSchema, optionalImageUrlSchema,
} from '@litostudio/ui-cms'
import { cn } from '@/lib/utils'
import type { SeoMetadata, SeoSaveRequest } from '@/types/content.types'
import type { PAGE_TYPES, SeoPageType } from './SeoPageContainer'
import { LocaleSwitcher } from '@/components/molecules/LocaleSwitcher'

// 2026-07 standardization pass: register() → Controller (see
// cms-form-standardization-execution-plan-2026-07-16.md, Track A). URL
// fields now use the shared optionalWebsiteUrlSchema/optionalImageUrlSchema
// (packages/ui-cms/src/utils/validators.ts) instead of ad hoc `z.string().url()`.
const schema = z.object({
  title:               z.string().max(FIELD_LIMITS.META_TITLE).optional(),
  description:         z.string().max(FIELD_LIMITS.META_DESCRIPTION).optional(),
  keywords:            z.string().max(FIELD_LIMITS.META_KEYWORDS).optional(),
  canonical:           optionalWebsiteUrlSchema,
  robots:              z.string().max(100).optional(),
  noindex:             z.boolean().optional(),
  nofollow:            z.boolean().optional(),
  og_title:            z.string().max(255).optional(),
  og_description:      z.string().max(500).optional(),
  og_image:            optionalImageUrlSchema,
  og_url:              optionalWebsiteUrlSchema,
  og_type:             z.string().optional(),
  twitter_card:        z.enum(['summary', 'summary_large_image', 'app', 'player']).optional(),
  twitter_site:        z.string().max(100).optional(),
  twitter_title:       z.string().max(255).optional(),
  twitter_description: z.string().max(500).optional(),
  twitter_image:       optionalImageUrlSchema,
  schema_markup:       z.string().optional(), // JSON string input, parsed before save
})

const ROBOTS_OPTIONS: SelectOption[] = [
  { value: 'index, follow',     label: 'index, follow' },
  { value: 'noindex, follow',   label: 'noindex, follow' },
  { value: 'index, nofollow',   label: 'index, nofollow' },
  { value: 'noindex, nofollow', label: 'noindex, nofollow' },
]
const OG_TYPE_OPTIONS: SelectOption[] = [
  { value: 'website', label: 'website' },
  { value: 'article', label: 'article' },
  { value: 'profile', label: 'profile' },
]
const TWITTER_CARD_OPTIONS: SelectOption[] = [
  { value: 'summary_large_image', label: 'Summary with large image' },
  { value: 'summary',             label: 'Summary' },
]

type FormValues = z.infer<typeof schema>

interface Props {
  pageTypes: typeof PAGE_TYPES
  activeTab: SeoPageType
  onTabChange: (tab: SeoPageType) => void
  data: SeoMetadata
  isLoading: boolean
  saveStatus: 'idle' | 'saving' | 'saved' | 'error'
  serverError: string | null
  onSave: (values: SeoSaveRequest) => void
  /** 2026-08-11 (Phase 6): which locale's SEO meta is being edited — was
   * previously hardcoded to 'id' with no way to set per-locale meta tags
   * at all (real gap for the plan's "SEO hreflang" requirement — an 'en'
   * page rendering with 'id' meta_description). */
  locale: string
  onLocaleChange: (locale: string) => void
  /**
   * Active site's real domain (e.g. "litostudio.id"), or null when no
   * domain is connected yet. Used to bind the Google/Facebook previews to
   * a real URL instead of a hardcoded "yourdomain.com" placeholder — see
   * cms-settings-rbac-audit-2026-08-27.md §5.
   */
  siteDomain: string | null
}

export function SeoPageView({ pageTypes, activeTab, onTabChange, data, isLoading, saveStatus, serverError, onSave, locale, onLocaleChange, siteDomain }: Props) {
  const { control, handleSubmit, watch, reset } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '', description: '', keywords: '', canonical: '', robots: 'index, follow',
      noindex: false, nofollow: false,
      og_title: '', og_description: '', og_image: '', og_url: '', og_type: 'website',
      twitter_card: 'summary_large_image', twitter_site: '', twitter_title: '',
      twitter_description: '', twitter_image: '',
      schema_markup: '',
    },
  })

  // Reset form when tab changes or data loads
  useEffect(() => {
    reset({
      title:               data.title               ?? '',
      description:         data.description         ?? '',
      keywords:            data.keywords            ?? '',
      canonical:           data.canonical           ?? '',
      robots:              data.robots              ?? 'index, follow',
      noindex:             data.noindex             ?? false,
      nofollow:            data.nofollow            ?? false,
      og_title:            data.og_title            ?? '',
      og_description:      data.og_description      ?? '',
      og_image:            data.og_image            ?? '',
      og_url:              data.og_url              ?? '',
      og_type:             data.og_type             ?? 'website',
      twitter_card:        (data.twitter_card as FormValues['twitter_card']) ?? 'summary_large_image',
      twitter_site:        data.twitter_site        ?? '',
      twitter_title:       data.twitter_title       ?? '',
      twitter_description: data.twitter_description ?? '',
      twitter_image:       data.twitter_image       ?? '',
      schema_markup:       data.schema_markup ? JSON.stringify(data.schema_markup, null, 2) : '',
    })
  }, [data, reset])

  const title       = watch('title')
  const description = watch('description')
  const ogImage     = watch('og_image')
  const ogTitle     = watch('og_title') || title

  const handleFormSubmit = (values: FormValues) => {
    let schemaParsed: Record<string, unknown> | undefined
    if (values.schema_markup) {
      try { schemaParsed = JSON.parse(values.schema_markup) } catch { /* invalid JSON — skip */ }
    }
    onSave({
      ...values,
      og_url:       values.og_url       || undefined,
      og_image:     values.og_image     || undefined,
      canonical:    values.canonical    || undefined,
      twitter_image: values.twitter_image || undefined,
      schema_markup: schemaParsed,
    })
  }

  const titleLen = (title ?? '').length
  const descLen  = (description ?? '').length

  // Real page label for this tab (falls back to the tab key itself, never
  // a generic string) — pageTypes already carries the real label per tab,
  // it just wasn't threaded into the preview before this fix.
  const activePageLabel = pageTypes.find((pt) => pt.key === activeTab)?.label ?? String(activeTab)

  // Real preview URL: bind to the site's actual connected domain + this
  // tab's real slug, falling back to a clearly-labeled placeholder only
  // when no domain is connected yet (rather than always showing the same
  // hardcoded "yourdomain.com" regardless of site or page).
  const previewPath = activeTab === 'site' || activeTab === 'home' ? '' : `/${activeTab}`
  const previewHost  = siteDomain || 'yourdomain.com'
  const previewUrl   = `https://${previewHost}${previewPath}`

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">SEO Manager</h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
            Manage meta tags, Open Graph and social previews per page
          </p>
        </div>
        <LocaleSwitcher value={locale} onChange={onLocaleChange} />
        {saveStatus === 'saved' && (
          <div className="flex items-center gap-1.5 text-emerald-600">
            <CheckCircle className="w-4 h-4" />
            <span className="font-body text-sm">Saved</span>
          </div>
        )}
        {saveStatus === 'error' && (
          <div className="flex items-center gap-1.5 text-[var(--s-danger)]">
            <AlertCircle className="w-4 h-4" />
            <span className="font-body text-sm">Save failed</span>
          </div>
        )}
      </div>

      {/* Page type tabs */}
      <div className="border-b border-[var(--lito-border)] flex gap-0.5 overflow-x-auto">
        {pageTypes.map((pt) => (
          <button
            key={pt.key}
            type="button"
            onClick={() => onTabChange(pt.key)}
            className={cn(
              'px-4 py-2.5 font-body text-sm font-medium whitespace-nowrap transition-colors border-b-2 -mb-px',
              activeTab === pt.key
                ? 'border-[var(--lito-teal)] text-[var(--lito-teal)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            )}
          >
            {pt.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <FormSkeleton />
      ) : (
        <form onSubmit={handleSubmit(handleFormSubmit)} noValidate className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left column: form fields */}
            <div className="lg:col-span-2 space-y-5">
              {/* Basic SEO */}
              <div className="cms-card p-5 space-y-4">
                <div className="flex items-center gap-2 mb-1">
                  <Search className="w-4 h-4 text-[var(--text-muted)]" />
                  <h2 className="font-body text-sm font-semibold text-[var(--text-primary)]">Search Engine</h2>
                </div>
                <FormInput
                  name="title" control={control}
                  label="Meta Title" placeholder="Page title (50-60 chars ideal)"
                  maxLength={FIELD_LIMITS.META_TITLE}
                />
                <FormTextarea
                  name="description" control={control}
                  label="Meta Description" rows={3} placeholder="Page description (120-160 chars ideal)"
                  maxLength={FIELD_LIMITS.META_DESCRIPTION}
                />
                <FormInput
                  name="keywords" control={control}
                  label="Keywords" placeholder="photography, bali, wedding (comma-separated)"
                  maxLength={FIELD_LIMITS.META_KEYWORDS}
                />
                <FormInput
                  name="canonical" control={control}
                  label="Canonical URL" placeholder="https://yourdomain.com/page"
                />
                <div className="flex items-center gap-6">
                  <FormCheckbox name="noindex" control={control} label="noindex" />
                  <FormCheckbox name="nofollow" control={control} label="nofollow" />
                </div>
                <FormSelect name="robots" control={control} label="Robots" options={ROBOTS_OPTIONS} placeholder="Select a robots directive" />
              </div>

              {/* Open Graph */}
              <div className="cms-card p-5 space-y-4">
                <div className="flex items-center gap-2 mb-1">
                  <Share2 className="w-4 h-4 text-[var(--text-muted)]" />
                  <h2 className="font-body text-sm font-semibold text-[var(--text-primary)]">Open Graph (Facebook / LinkedIn)</h2>
                </div>
                <FormInput name="og_title" control={control} label="OG Title" placeholder="Overrides meta title for social" />
                <FormTextarea name="og_description" control={control} label="OG Description" rows={2} placeholder="Overrides meta description" />
                <FormInput name="og_image" control={control} label="OG Image URL" placeholder="https://… (1200×630 recommended)" />
                <FormInput name="og_url" control={control} label="OG URL" placeholder="Canonical URL for social share" />
                <FormSelect name="og_type" control={control} label="OG Type" options={OG_TYPE_OPTIONS} placeholder="Select an Open Graph type" />
              </div>

              {/* Twitter / X */}
              <div className="cms-card p-5 space-y-4">
                <div className="flex items-center gap-2 mb-1">
                  <Twitter className="w-4 h-4 text-[var(--text-muted)]" />
                  <h2 className="font-body text-sm font-semibold text-[var(--text-primary)]">Twitter / X Card</h2>
                </div>
                <FormSelect name="twitter_card" control={control} label="Card Type" options={TWITTER_CARD_OPTIONS} placeholder="Select a Twitter card type" />
                <FormInput name="twitter_site" control={control} label="Twitter @site" placeholder="@yourbrand" />
                <FormInput name="twitter_title" control={control} label="Twitter Title" placeholder="Overrides OG title for Twitter" />
                <FormTextarea name="twitter_description" control={control} label="Twitter Description" rows={2} placeholder="Overrides OG description" />
                <FormInput name="twitter_image" control={control} label="Twitter Image URL" placeholder="https://… (1200×628 recommended)" />
              </div>

              {/* Schema.org JSON-LD */}
              <div className="cms-card p-5 space-y-3">
                <div className="flex items-center gap-2 mb-1">
                  <Globe className="w-4 h-4 text-[var(--text-muted)]" />
                  <h2 className="font-body text-sm font-semibold text-[var(--text-primary)]">Schema Markup (JSON-LD)</h2>
                </div>
                <p className="font-body text-xs text-[var(--text-muted)]">
                  Structured data for Google rich results. Must be valid JSON.
                </p>
                <FormTextarea
                  name="schema_markup" control={control}
                  rows={8}
                  textareaClassName="font-mono text-xs"
                  placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": ""\n}'}
                />
              </div>

              {serverError && (
                <div className="px-3 py-2 rounded-lg border border-[var(--cms-danger)] bg-[var(--cms-danger-bg)]" role="alert">
                  <p className="font-body text-xs text-[var(--cms-danger)]">{serverError}</p>
                </div>
              )}

              <div className="flex justify-end">
                <Button skin="cms" type="submit" leftIcon={<Save className="w-4 h-4" />} loading={saveStatus === 'saving'}>
                  Save SEO
                </Button>
              </div>
            </div>

            {/* Right column: previews */}
            <div className="space-y-5">
              {/* Google search preview */}
              <div className="cms-card p-4 space-y-2">
                <p className="font-body text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide">Google Preview</p>
                <div className="space-y-0.5">
                  <p className="font-body text-[13px] text-blue-700 truncate">{title || activePageLabel}</p>
                  <p className="font-body text-[11px] text-emerald-700 truncate">{previewUrl}</p>
                  <p className="font-body text-[11px] text-[var(--text-muted)] line-clamp-2">
                    {description || 'Page description will appear here. Write 120–160 chars for best results.'}
                  </p>
                </div>
              </div>

              {/* Facebook OG preview */}
              <div className="cms-card overflow-hidden">
                <p className="font-body text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide px-4 pt-4 pb-2">Facebook Preview</p>
                {ogImage ? (
                  <AppImage src={ogImage} alt="OG preview" objectFit="cover" priority wrapperStyle={{ width: '100%', height: 144 }} style={{ width: '100%', height: '100%' }} />
                ) : (
                  <div className="w-full h-36 bg-[var(--lito-cream-alt)] flex items-center justify-center">
                    <Share2 className="w-8 h-8 text-[var(--text-faint)]" />
                  </div>
                )}
                <div className="px-3 py-2 bg-[var(--lito-cream-alt)]">
                  <p className="font-body text-[10px] text-[var(--text-muted)] uppercase">{previewHost}</p>
                  <p className="font-body text-[12px] font-semibold text-[var(--text-primary)] truncate">{ogTitle || activePageLabel}</p>
                  <p className="font-body text-[11px] text-[var(--text-muted)] line-clamp-2">
                    {watch('og_description') || description || 'Description'}
                  </p>
                </div>
              </div>

              {/* Quick SEO checklist */}
              <div className="cms-card p-4 space-y-2">
                <p className="font-body text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wide">SEO Checklist</p>
                {[
                  { label: 'Meta title set',       ok: !!title },
                  { label: 'Meta description set', ok: !!description },
                  { label: 'Title ≤ 60 chars',     ok: titleLen > 0 && titleLen <= 60 },
                  { label: 'Description ≤ 160',    ok: descLen > 0 && descLen <= 160 },
                  { label: 'OG image set',          ok: !!watch('og_image') },
                  // Checked against the *saved* record, not the live form
                  // default — twitter_card defaults to 'summary_large_image'
                  // in defaultValues, so checking watch('twitter_card') was
                  // true even on a completely blank, never-saved page. See
                  // cms-settings-rbac-audit-2026-08-27.md §5.
                  { label: 'Twitter card set',      ok: !!data.twitter_card },
                ].map(({ label, ok }) => (
                  <div key={label} className="flex items-center gap-2">
                    <div className={cn('w-3.5 h-3.5 rounded-full flex-shrink-0', ok ? 'bg-emerald-500' : 'bg-[var(--lito-border)]')} />
                    <span className={cn('font-body text-xs', ok ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]')}>{label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
