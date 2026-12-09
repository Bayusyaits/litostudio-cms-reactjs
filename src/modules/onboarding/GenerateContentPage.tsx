/**
 * GenerateContentPage — /onboarding/generate
 *
 * Post-site-creation step: user fills business brief, AI generates
 * personalized copy for selected pages, preview → apply or skip.
 *
 * Flow:
 *   1. Brief form  (tagline, description, target_market, brand_tone, brand_keywords)
 *      + page checklist (pre-checked per template defaults)
 *   2. Loading → AI generates preview
 *   3. Preview sidebar — "Looks good, apply" / "Regenerate" / "Skip"
 *   4. Apply → seed to DB → navigate to /dashboard
 */

import { resolveAfterOnboarding } from './afterOnboarding'
import { useState, useCallback, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Sparkles, ArrowRight, SkipForward, RefreshCw,
  CheckCircle2, Globe, ChevronDown, ChevronUp, Loader2, FileText, Lock,
} from 'lucide-react'
import { http } from '@litostudio/ui-cms'
import { Button, FormInput, FormTextarea, getErrorMessage } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'
import { BrandColorPicker } from './BrandColorPicker'
import {
  TONE_PALETTES, TEMPLATE_DEFAULTS, resolveTemplate, toneForColors, pickTemplateColors,
  type BrandTone, type BrandColors, type ColorKey,
} from './brandPalettes'

// ── Types ─────────────────────────────────────────────────────────────────────


interface BriefForm {
  tagline:       string
  description:   string
  targetMarket:  string
  brandTone:     BrandTone
  brandKeywords: string   // comma-separated in form; split before API call
  linkedinUrl:   string
  facebookUrl:   string
  instagramUrl:  string
}

/** Shape of GET /sites/:id/business-profile once a profile has been submitted. */
interface StoredProfile {
  tagline?: string; description?: string; targetMarket?: string
  brandTone?: BrandTone; brandColors?: Partial<BrandColors> | null; brandKeywords?: string[]
  linkedinUrl?: string | null; facebookUrl?: string | null; instagramUrl?: string | null
  documentFilename?: string | null; documentUrl?: string | null
  generationsLeft: number
}

const MAX_PDF_BYTES = 2 * 1024 * 1024

// Mirrors the server allow-list (apps/backend .../document-url.service.ts) for instant feedback;
// the server re-validates and actually fetches the file.
const PDF_LINK_SUGGESTION =
  'Upload the PDF directly (max 2 MB), or paste a secure https share link from AWS S3/CloudFront, Google Drive or Microsoft OneDrive/SharePoint set to "Anyone with the link can view".'

function pdfLinkError(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  let u: URL
  try { u = new URL(v) } catch { return `That is not a valid link. ${PDF_LINK_SUGGESTION}` }
  const h = u.hostname.toLowerCase()
  if (u.protocol !== 'https:') return `Only secure https links are accepted. ${PDF_LINK_SUGGESTION}`
  if (u.username || u.password) return `Links containing credentials are not accepted. ${PDF_LINK_SUGGESTION}`
  const ok =
    ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com', '1drv.ms', 'onedrive.live.com'].includes(h) ||
    ['.amazonaws.com', '.cloudfront.net', '.sharepoint.com'].some((sfx) => h.endsWith(sfx) && h.length > sfx.length)
  return ok ? null : `That link is not from a supported provider. ${PDF_LINK_SUGGESTION}`
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(new Error('Could not read the file'))
    r.readAsDataURL(file)
  })
}

interface GeneratedSection {
  section_type: string
  sort_order:   number
  is_visible:   boolean
  props:        Record<string, unknown>
}

interface GeneratedPage {
  slug:     string
  title:    string
  sections: GeneratedSection[]
}

// ── Constants ─────────────────────────────────────────────────────────────────

// Pages available per template — used to pre-check the checklist
const TEMPLATE_PAGES: Record<string, Array<{ slug: string; label: string }>> = {
  lito: [
    { slug: 'home',     label: 'Home' },
    { slug: 'about',    label: 'About' },
    { slug: 'contact',  label: 'Contact' },
  ],
  fashion: [
    { slug: 'home',     label: 'Home' },
    { slug: 'about',    label: 'About' },
    { slug: 'contact',  label: 'Contact' },
  ],
  beauty: [
    { slug: 'home',     label: 'Home' },
    { slug: 'about',    label: 'About' },
    { slug: 'contact',  label: 'Contact' },
  ],
}

const BRAND_TONES: Array<{ value: BrandTone; label: string; desc: string }> = [
  { value: 'professional', label: 'Professional', desc: 'Authoritative & clear' },
  { value: 'warm',         label: 'Warm',         desc: 'Friendly & personal' },
  { value: 'bold',         label: 'Bold',         desc: 'Direct & punchy' },
  { value: 'minimal',      label: 'Minimal',      desc: 'Understated & precise' },
  { value: 'playful',      label: 'Playful',      desc: 'Energetic & creative' },
  { value: 'custom',       label: 'Custom',       desc: 'Your own colors' },
]

const briefSchema = z.object({
  tagline:       z.string().min(3, 'Add a tagline').max(100),
  description:   z.string().min(10, 'Describe your business').max(500),
  targetMarket:  z.string().min(3, 'Who is your target client?').max(200),
  brandTone:     z.enum(['professional', 'warm', 'bold', 'minimal', 'playful', 'custom']),
  brandKeywords: z.string().min(1, 'Add at least one keyword'),
  linkedinUrl:   z.string().max(300).refine((v) => !v || /linkedin\.com\/./i.test(v), 'Enter a linkedin.com profile or company link'),
  facebookUrl:   z.string().max(300).refine((v) => !v || /(facebook|fb)\.com\/./i.test(v), 'Enter a facebook.com page link'),
  instagramUrl:  z.string().max(300).refine((v) => !v || /instagram\.com\/./i.test(v), 'Enter an instagram.com profile link'),
})

// ── Sub-components ────────────────────────────────────────────────────────────

function PageChecklist({
  pages,
  selected,
  onChange,
}: {
  pages: Array<{ slug: string; label: string }>
  selected: Set<string>
  onChange: (slug: string) => void
}) {
  return (
    <div className="space-y-2">
      <label className="cms-label">Pages to generate</label>
      <div className="flex flex-wrap gap-2">
        {pages.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => onChange(p.slug)}
            className={[
              'flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-body transition-all',
              selected.has(p.slug)
                ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10 text-[var(--lito-teal)]'
                : 'border-[var(--lito-border)] text-[var(--text-muted)] hover:border-[var(--lito-teal)]/40',
            ].join(' ')}
          >
            {selected.has(p.slug) && <CheckCircle2 className="w-3 h-3" />}
            {p.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function PreviewPanel({
  pages,
  onApply,
  onRegenerate,
  onSkip,
  applying,
  generationsLeft,
}: {
  generationsLeft: number
  pages: GeneratedPage[]
  onApply: () => void
  onRegenerate: () => void
  onSkip: () => void
  applying: boolean
}) {
  const [expanded, setExpanded] = useState<string | null>(pages[0]?.slug ?? null)

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
          Preview generated content
        </h3>
        <p className="font-body text-sm text-[var(--text-muted)]">
          Review the copy below. You can regenerate or apply directly.
        </p>
      </div>

      <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
        {pages.map((page) => (
          <div
            key={page.slug}
            className="border border-[var(--lito-border)] rounded-xl overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setExpanded(expanded === page.slug ? null : page.slug)}
              className="w-full flex items-center justify-between px-4 py-3 bg-[var(--cms-surface-2)] hover:bg-[var(--cms-surface-3)] transition-colors"
            >
              <span className="font-body text-sm font-semibold text-[var(--text-primary)] capitalize">
                {page.title}
              </span>
              {expanded === page.slug
                ? <ChevronUp className="w-4 h-4 text-[var(--text-muted)]" />
                : <ChevronDown className="w-4 h-4 text-[var(--text-muted)]" />}
            </button>

            {expanded === page.slug && (
              <div className="divide-y divide-[var(--lito-border)]">
                {page.sections.map((sec, i) => {
                  const textFields = Object.entries(sec.props).filter(
                    ([k, v]) =>
                      typeof v === 'string' &&
                      ['title', 'heading', 'subtitle', 'description', 'eyebrow', 'subheading'].includes(k),
                  )
                  if (textFields.length === 0) return null
                  return (
                    <div key={i} className="px-4 py-3 space-y-1.5">
                      <p className="font-body text-xs text-[var(--text-muted)] uppercase tracking-wider">
                        {sec.section_type}
                      </p>
                      {textFields.map(([k, v]) => (
                        <div key={k} className="flex gap-2">
                          <span className="font-body text-xs text-[var(--text-secondary)] w-20 flex-shrink-0 capitalize">
                            {k}:
                          </span>
                          <span className="font-body text-xs text-[var(--text-primary)] leading-relaxed">
                            {String(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 pt-2">
        <Button skin="cms"
          className="w-full"
          rightIcon={<ArrowRight className="w-4 h-4" />}
          onClick={onApply}
          loading={applying}
          disabled={applying}
        >
          Looks good — apply content
        </Button>
        {generationsLeft > 0 ? (
          <Button skin="cms"
            variant="secondary"
            className="w-full"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={onRegenerate}
            disabled={applying}
          >
            Regenerate ({generationsLeft} left)
          </Button>
        ) : (
          <p className="text-center text-xs font-body text-[var(--text-muted)]">
            You've used both AI generations. Apply this version or edit manually later.
          </p>
        )}
        <Button skin="cms"
          variant="ghost"
          className="w-full"
          onClick={onSkip}
          disabled={applying}
        >
          Skip, I'll edit manually
        </Button>
      </div>
    </div>
  )
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function GenerateContentPage() {
  const [searchParams] = useSearchParams()
  const navigate       = useNavigate()

  const siteId       = searchParams.get('siteId') ?? ''
  const templateSlug = searchParams.get('template') ?? 'lito'

  const availablePages = TEMPLATE_PAGES[templateSlug] ?? TEMPLATE_PAGES.lito
  const [selectedPages, setSelectedPages] = useState<Set<string>>(
    new Set(availablePages.map((p) => p.slug)),
  )

  const [phase, setPhase]         = useState<'form' | 'loading' | 'preview'>('form')
  const [preview, setPreview]     = useState<GeneratedPage[]>([])
  const [applying, setApplying]   = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [stored, setStored]       = useState<StoredProfile | null>(null)
  const [generationsLeft, setGenerationsLeft] = useState(2)
  const [pdf, setPdf]             = useState<File | null>(null)
  const [pdfMode, setPdfMode]     = useState<'upload' | 'link'>('upload')
  const [pdfLink, setPdfLink]     = useState('')
  const pdfLinkProblem = pdfMode === 'link' ? pdfLinkError(pdfLink) : null
  // Colors follow the brand tone (preset palette) — editing any color flips the tone to "custom".
  const [colors, setColors]       = useState<BrandColors>({ ...TEMPLATE_DEFAULTS[resolveTemplate(templateSlug)], ...TONE_PALETTES.professional })
  // Business details are accepted once; after the first generation they are read-only.
  const locked = !!stored?.tagline

  const form = useForm<BriefForm>({
    resolver: zodResolver(briefSchema),
    defaultValues: {
      tagline:       '',
      description:   '',
      targetMarket:  '',
      brandTone:     'professional',
      brandKeywords: '',
      linkedinUrl:   '',
      facebookUrl:   '',
      instagramUrl:  '',
    },
  })

  useEffect(() => {
    if (!siteId) return
    http.get<ApiResponse<StoredProfile>>(`/api/v1/cms/sites/${siteId}/business-profile`)
      .then((res) => {
        const p = res.data
        if (!p) return
        setGenerationsLeft(p.generationsLeft ?? 2)
        if (p.tagline) {
          setStored(p)
          form.reset({
            tagline: p.tagline, description: p.description ?? '', targetMarket: p.targetMarket ?? '',
            brandTone: p.brandTone ?? 'professional', brandKeywords: (p.brandKeywords ?? []).join(', '),
            linkedinUrl: p.linkedinUrl ?? '', facebookUrl: p.facebookUrl ?? '', instagramUrl: p.instagramUrl ?? '',
          })
          setColors((prev) => ({ ...prev, ...(p.brandColors ?? {}) }))
        }
      })
      .catch(() => { /* no profile yet — show the empty form */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId])

  const togglePage = useCallback((slug: string) => {
    setSelectedPages((prev) => {
      const next = new Set(prev)
      if (next.has(slug)) next.delete(slug)
      else next.add(slug)
      return next
    })
  }, [])

  const handleGenerate = async (values: BriefForm) => {
    if (selectedPages.size === 0) {
      setError('Select at least one page to generate.')
      return
    }
    if (generationsLeft <= 0) {
      setError('You have used both AI generations. Edit your content manually.')
      return
    }
    if (!locked && pdfMode === 'link' && pdfLinkProblem) {
      setError(pdfLinkProblem)
      return
    }
    setError(null)
    setPhase('loading')
    try {
      let document: { filename: string; base64: string } | undefined
      if (!locked && pdfMode === 'upload' && pdf) {
        if (pdf.type !== 'application/pdf' || pdf.size > MAX_PDF_BYTES) {
          throw new Error('Company profile must be a PDF under 2 MB. You can also paste a secure Google Drive, OneDrive or AWS link.')
        }
        document = { filename: pdf.name, base64: await fileToBase64(pdf) }
      }
      const res = await http.post<ApiResponse<{ pages: GeneratedPage[]; generationsLeft: number }>>(
        `/api/v1/cms/sites/${siteId}/generate-content`,
        {
          // Once a profile exists the server ignores `brief` and uses what it stored.
          ...(locked ? {} : {
            brief: {
              tagline:       values.tagline.trim(),
              description:   values.description.trim(),
              targetMarket:  values.targetMarket.trim(),
              brandTone:     values.brandTone,
              brandColors:   pickTemplateColors(colors, templateSlug),
              brandKeywords: values.brandKeywords.split(',').map((k) => k.trim()).filter(Boolean),
              ...(values.linkedinUrl.trim()  ? { linkedinUrl:  values.linkedinUrl.trim() }  : {}),
              ...(values.facebookUrl.trim()  ? { facebookUrl:  values.facebookUrl.trim() }  : {}),
              ...(values.instagramUrl.trim() ? { instagramUrl: values.instagramUrl.trim() } : {}),
              ...(document ? { document } : {}),
              ...(!locked && pdfMode === 'link' && pdfLink.trim() ? { documentUrl: pdfLink.trim() } : {}),
            },
          }),
          pages:         [...selectedPages],
          template_slug: templateSlug,
        },
      )
      setPreview(res.data?.pages ?? [])
      setGenerationsLeft(res.data?.generationsLeft ?? 0)
      // Profile now exists server-side → lock the form for any regenerate.
      setStored((prev) => prev ?? { ...values, brandKeywords: [], generationsLeft: res.data?.generationsLeft ?? 0 })
      setPhase('preview')
    } catch (err) {
      setError(getErrorMessage(err))
      setPhase('form')
    }
  }

  const handleApply = async () => {
    setApplying(true)
    setError(null)
    try {
      await http.post(`/api/v1/cms/sites/${siteId}/apply-generated-content`, { pages: preview })
      navigate(await resolveAfterOnboarding(), { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply content.')
      setApplying(false)
    }
  }

  const handleRegenerate = () => {
    setPhase('form')
    setPreview([])
  }

  // Skipping AI content still applies the chosen tone/colors and makes sure the site has its Home page.
  const handleSkip = async () => {
    try {
      await http.put(`/api/v1/cms/sites/${siteId}/brand-colors`, pickTemplateColors(colors, templateSlug))
    } catch { /* non-fatal: colors/Home can be set later in Themes / Pages */ }
    navigate(await resolveAfterOnboarding(), { replace: true })
  }

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto bg-[var(--cms-main-bg)] px-4 py-12 flex">
      {/* m-auto centers when short, and lets the page scroll from the top when tall */}
      <div className="w-full max-w-xl m-auto">
        {/* Brand */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Globe className="w-6 h-6 text-[var(--lito-gold)]" />
            <span className="font-display text-xl font-bold text-[var(--text-primary)]">
              Lito Studio
            </span>
          </div>
          <p className="font-body text-sm text-[var(--text-muted)]">
            Let's personalize your site content
          </p>
        </div>

        <div className="cms-card p-8">
          {/* ── Loading ── */}
          {phase === 'loading' && (
            <div className="flex flex-col items-center justify-center py-16 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[var(--lito-teal)]/10 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-[var(--lito-teal)] animate-spin" />
              </div>
              <div className="text-center">
                <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Generating your content…
                </p>
                <p className="font-body text-sm text-[var(--text-muted)] mt-1">
                  Claude is writing personalized copy for your pages.
                </p>
              </div>
            </div>
          )}

          {/* ── Preview ── */}
          {phase === 'preview' && (
            <PreviewPanel
              pages={preview}
              onApply={handleApply}
              onRegenerate={handleRegenerate}
              onSkip={handleSkip}
              applying={applying}
              generationsLeft={generationsLeft}
            />
          )}

          {/* ── Brief form ── */}
          {phase === 'form' && (
            <form onSubmit={form.handleSubmit(handleGenerate)} className="space-y-5" noValidate>
              <div className="space-y-1">
                <div className="w-12 h-12 rounded-2xl bg-[var(--lito-teal)]/10 flex items-center justify-center mb-4">
                  <Sparkles className="w-6 h-6 text-[var(--lito-teal)]" />
                </div>
                <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                  Tell us about your business
                </h2>
                <p className="font-body text-sm text-[var(--text-muted)]">
                  AI will write personalized copy for your selected pages. Takes ~15 seconds.
                </p>
                <p className="font-body text-xs text-[var(--text-muted)] flex items-center gap-1.5 pt-1">
                  {locked && <Lock className="w-3 h-3" />}
                  {locked
                    ? 'Your business details were saved and can\'t be submitted again. '
                    : 'Details can be submitted once. '}
                  <strong>{generationsLeft}</strong> of 2 AI generations left.
                </p>
              </div>

              <FormInput
                name="tagline"
                disabled={locked}
                control={form.control}
                label="Tagline"
                placeholder="e.g. We capture stories that matter"
                required
              />

              <FormTextarea
                name="description"
                control={form.control}
                label="Business description"
                placeholder="2–3 sentences about what you do, how you do it, and why it matters."
                rows={4}
                maxLength={500}
                disabled={locked}
                required
              />

              <FormInput
                name="targetMarket"
                disabled={locked}
                control={form.control}
                label="Target market"
                placeholder="e.g. Couples, 25–40, premium wedding budget"
                required
              />

              {/* Brand tone */}
              <div className="space-y-2">
                <label className="cms-label">
                  Brand tone <span className="text-[var(--s-danger)] ml-0.5">*</span>
                </label>
                <Controller
                  name="brandTone"
                  control={form.control}
                  render={({ field }) => (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {BRAND_TONES.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          disabled={locked}
                          onClick={() => {
                            field.onChange(t.value)
                            if (t.value !== 'custom') setColors((c) => ({ ...c, ...TONE_PALETTES[t.value as Exclude<BrandTone, 'custom'>] }))
                          }}
                          className={[
                            'p-2.5 rounded-xl border-2 text-center transition-all',
                            field.value === t.value
                              ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10'
                              : 'border-[var(--lito-border)] hover:border-[var(--lito-teal)]/40',
                          ].join(' ')}
                        >
                          <div className="font-body text-xs font-semibold text-[var(--text-primary)]">
                            {t.label}
                          </div>
                          <div className="font-body text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">
                            {t.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                />
              </div>

              {/* Brand colors — roles depend on the selected template; preset per tone */}
              <div className="space-y-3">
                <label className="cms-label">Brand colors</label>
                <p className="font-body text-xs text-[var(--text-muted)] -mt-1">
                  Matched to the <strong className="capitalize">{resolveTemplate(templateSlug)}</strong> template.
                  Change any color and your tone becomes <strong>Custom</strong>.
                </p>
                <BrandColorPicker
                  template={templateSlug}
                  colors={colors}
                  disabled={locked}
                  onChange={(key: ColorKey, hex: string) => {
                    const next = { ...colors, [key]: hex }
                    setColors(next)
                    form.setValue('brandTone', toneForColors(next, templateSlug), { shouldDirty: true })
                  }}
                />
                {/* Live mini preview */}
                <div
                  className="rounded-xl border border-[var(--lito-border)] p-4 flex items-center justify-between gap-3"
                  style={{ background: colors.bg, color: colors.text }}
                  aria-label="Color preview"
                >
                  <div>
                    <div className="font-display text-base font-semibold">Your headline</div>
                    <div className="font-body text-xs opacity-70">Body text on your background</div>
                  </div>
                  <span
                    className="px-3 py-1.5 rounded-full text-xs font-semibold"
                    style={{ background: colors.accent, color: colors.bg }}
                  >
                    Button
                  </span>
                </div>
              </div>

              <FormInput
                name="brandKeywords"
                disabled={locked}
                control={form.control}
                label="Brand keywords (comma-separated)"
                placeholder="e.g. timeless, editorial, cinematic, intimate"
                required
              />

              {/* Social profiles + company profile PDF — submitted once, used as AI context */}
              <div className="space-y-3">
                <label className="cms-label">Online presence <span className="text-[var(--text-muted)] font-normal">(optional)</span></label>
                <FormInput name="linkedinUrl"  control={form.control} disabled={locked} label="LinkedIn" placeholder="https://linkedin.com/company/your-business" />
                <FormInput name="facebookUrl"  control={form.control} disabled={locked} label="Facebook" placeholder="https://facebook.com/your-page" />
                <FormInput name="instagramUrl" control={form.control} disabled={locked} label="Instagram" placeholder="https://instagram.com/your-handle" />
              </div>

              <div className="space-y-2">
                <label className="cms-label">Company profile PDF <span className="text-[var(--text-muted)] font-normal">(optional)</span></label>
                {locked ? (
                  <p className="text-xs font-body text-[var(--text-muted)] flex items-center gap-1.5 break-all">
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    {stored?.documentFilename ?? 'No document provided'}
                  </p>
                ) : (
                  <>
                    <div className="inline-flex rounded-full border border-[var(--lito-border)] p-0.5 text-xs font-body">
                      {(['upload', 'link'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => { setPdfMode(m); setError(null) }}
                          className={[
                            'px-3 py-1 rounded-full transition-all',
                            pdfMode === m ? 'bg-[var(--lito-teal)]/10 text-[var(--lito-teal)] font-semibold' : 'text-[var(--text-muted)]',
                          ].join(' ')}
                        >
                          {m === 'upload' ? 'Upload (max 2 MB)' : 'Paste link'}
                        </button>
                      ))}
                    </div>

                    {pdfMode === 'upload' ? (
                      <>
                        <input
                          type="file"
                          accept="application/pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0] ?? null
                            if (f && (f.type !== 'application/pdf' || f.size > MAX_PDF_BYTES)) {
                              setError('Company profile must be a PDF under 2 MB. Larger file? Switch to "Paste link" and use a Google Drive, OneDrive or AWS link.')
                              e.target.value = ''
                              setPdf(null)
                              return
                            }
                            setError(null)
                            setPdf(f)
                          }}
                          className="block w-full text-sm font-body text-[var(--text-secondary)] file:mr-3 file:rounded-lg file:border file:border-[var(--lito-border)] file:bg-transparent file:px-3 file:py-1.5"
                        />
                        {pdf && <p className="text-xs font-body text-[var(--text-muted)]">{pdf.name}</p>}
                      </>
                    ) : (
                      <div className="space-y-1">
                        <input
                          type="url"
                          inputMode="url"
                          value={pdfLink}
                          onChange={(e) => setPdfLink(e.target.value)}
                          aria-invalid={!!pdfLinkProblem}
                          placeholder="https://drive.google.com/file/d/…/view"
                          className={['cms-input w-full', pdfLinkProblem ? 'border-[var(--s-danger)]' : ''].join(' ')}
                        />
                        {pdfLinkProblem ? (
                          <p className="text-xs text-[var(--s-danger)] font-body" role="alert">{pdfLinkProblem}</p>
                        ) : (
                          <p className="text-xs font-body text-[var(--text-muted)]">
                            Accepted: AWS S3/CloudFront, Google Drive, Microsoft OneDrive/SharePoint. Must be https and shared as "Anyone with the link can view".
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <PageChecklist
                pages={availablePages}
                selected={selectedPages}
                onChange={togglePage}
              />

              {error && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200">
                  <p className="text-xs text-red-600 font-body">{error}</p>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <Button skin="cms"
                  type="button"
                  variant="ghost"
                  className="flex-1"
                  leftIcon={<SkipForward className="w-4 h-4" />}
                  onClick={handleSkip}
                >
                  Skip
                </Button>
                <Button skin="cms"
                  type="submit"
                  className="flex-2"
                  leftIcon={<Sparkles className="w-4 h-4" />}
                  rightIcon={<ArrowRight className="w-4 h-4" />}
                  loading={phase as string === 'loading'}
                  disabled={generationsLeft <= 0}
                >
                  {generationsLeft <= 0 ? 'No generations left' : 'Generate content'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
