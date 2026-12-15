/**
 * OnboardingPage — shown ONLY when user has no organization or no active site.
 *
 * Logic:
 *   - If user already has org + site (shouldShowOnboarding = false),
 *     this page NEVER renders — DashboardLayout redirects to /dashboard.
 *   - Step 1: Choose a plan (Free starts immediately; paid → checkout / requested)
 *   - Step 2: Create workspace — organization + first website in ONE request
 *   - Step 3: Setup checklist (done → go to dashboard)
 *
 * Forms use react-hook-form + zod (schema validation). No Formik. No manual validation.
 */

import { useState, useEffect } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Building2, Globe, Layers, CheckCircle2, ArrowRight,
  Camera, Star, Package, Navigation, LayoutGrid, Rocket,
  ChevronRight, Palette, FileText,
} from 'lucide-react'
import { authService } from '@/services/auth.service'
import { PlanStep } from './PlanStep'
import { resolveAfterOnboarding } from './afterOnboarding'
import { useAuthStore } from '@/stores/auth.store'
import { orgService, useOrgStore, useWebsiteStore, Button, FormInput, BlockIcon, getErrorMessage, useToast } from '@litostudio/ui-cms'
import type { Organization, Site, PlanOption } from '@litostudio/ui-cms'

// ── Constants ────────────────────────────────────────────────────────────────
// icon/preview = Lucide icon name (see blockIcons.tsx ICON_MAP) — were raw
// emoji until the 2026-07 icon cleanup.

const ORG_TYPES = [
  { value: 'food_beverage', label: 'Food & Beverage',     icon: 'UtensilsCrossed' },
  { value: 'retail',       label: 'Retail Store',         icon: 'Store' },
  { value: 'fashion',      label: 'Fashion & Apparel',    icon: 'Shirt' },
  { value: 'beauty',       label: 'Beauty & Wellness',    icon: 'Sparkles' },
  { value: 'photography',  label: 'Photography',           icon: 'Camera' },
  { value: 'videography',  label: 'Videography',           icon: 'Clapperboard' },
  { value: 'travel',       label: 'Travel & Tourism',     icon: 'Plane' },
  { value: 'agency',       label: 'Creative Agency',      icon: 'Palette' },
  { value: 'services',     label: 'Professional Services', icon: 'Briefcase' },
  { value: 'other',        label: 'Other',                icon: 'Globe' },
]

const TEMPLATES = [
  { value: 'lito',     label: 'Photography', preview: 'Camera',  description: 'Visual storytelling, stories, and services' },
  { value: 'fashion',  label: 'Fashion',     preview: 'Shirt',   description: 'Bold, editorial, seasonal collections' },
  { value: 'beauty',   label: 'Beauty',      preview: 'Flower',  description: 'Clean, product-forward, aspirational' },
  { value: 'blank',    label: 'Blank',       preview: 'FileText', description: 'Start from scratch with empty canvas' },
]

const CHECKLIST_ITEMS = [
  { id: 'logo',       icon: <Camera className="w-4 h-4" />,      label: 'Upload your logo',         route: '/settings/design' },
  { id: 'hero',       icon: <Star className="w-4 h-4" />,        label: 'Add a hero banner',        route: '/hero' },
  { id: 'services',   icon: <Layers className="w-4 h-4" />,      label: 'Add your services',        route: '/services' },
  { id: 'products',   icon: <Package className="w-4 h-4" />,     label: 'Add your first product',   route: '/products' },
  { id: 'navigation', icon: <Navigation className="w-4 h-4" />,  label: 'Set up menu (Pages)',      route: '/pages' },
  { id: 'theme',      icon: <Palette className="w-4 h-4" />,     label: 'Choose a theme',           route: '/themes' },
  { id: 'pages',      icon: <FileText className="w-4 h-4" />,    label: 'Create your first page',   route: '/pages' },
  { id: 'publish',    icon: <Rocket className="w-4 h-4" />,      label: 'Publish your website',     route: '/deployments' },
]

// ── Zod schema ────────────────────────────────────────────────────────────────

const orgSchema = z.object({
  name:     z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  type:     z.string().min(1, 'Select an organization type'),
  domain:   z.string().trim().max(253).optional(),
  template: z.string().min(1, 'Select a template'),
})
type OrgForm = z.infer<typeof orgSchema>

// ── Step indicator ────────────────────────────────────────────────────────────

function StepIndicator({ step, total, onSelect, canOpen }: { step: number; total: number; onSelect: (n: number) => void; canOpen: (n: number) => boolean }) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {Array.from({ length: total }).map((_, i) => {
        const n = i + 1
        const open = canOpen(n)
        return (
          <div key={i} className="flex items-center gap-2">
            <button
              type="button"
              disabled={!open}
              aria-label={`Go to step ${n}`}
              aria-current={n === step ? 'step' : undefined}
              onClick={() => onSelect(n)}
              className={[
                'w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all',
                n < step   ? 'bg-[var(--lito-teal)] text-white' : '',
                n === step ? 'bg-[var(--lito-gold)] text-[var(--lito-dark)] ring-4 ring-[var(--lito-gold)]/20' : '',
                n > step   ? 'bg-[var(--cms-surface-3)] text-[var(--text-muted)]' : '',
                open ? 'cursor-pointer' : 'cursor-not-allowed opacity-60',
              ].join(' ')}
            >
              {n < step ? <CheckCircle2 className="w-4 h-4" /> : n}
            </button>
            {i < total - 1 && (
              <div className={['w-12 h-0.5 transition-all', n < step ? 'bg-[var(--lito-teal)]' : 'bg-[var(--cms-surface-3)]'].join(' ')} />
            )}
          </div>
        )
      })}
    </div>
  )
}

// ── Step 1: Create workspace (organization + first website, one request) ─────

type TemplateSlug = 'lito' | 'fashion' | 'beauty' | 'blank'

const WORKSPACE_FORM_ID = 'onboarding-workspace-form'

function CreateWorkspaceStep({ plan, draft, onDraftChange, onValidChange, onBack, onComplete }: {
  plan: PlanOption
  draft: OrgForm | null
  onDraftChange: (v: OrgForm) => void
  onValidChange: (valid: boolean) => void
  onBack: () => void
  onComplete: (org: Organization, site: Site | null, template: TemplateSlug) => void
}) {
  const qc = useQueryClient()
  const { org: existingOrg, setOrg } = useOrgStore()
  const { setActiveSite } = useWebsiteStore()
  const { user, setUser } = useAuthStore()
  const toast = useToast()

  const form = useForm<OrgForm>({
    resolver: zodResolver(orgSchema),
    // Priority: what the user already typed in this wizard → an organization that already exists
    // (re-submitting UPDATES it, never duplicates) → blank.
    defaultValues: draft ?? {
      name: existingOrg?.name ?? '',
      type: (existingOrg?.settings?.business_type as string | undefined) ?? '',
      domain: '', template: 'lito',
    },
    mode: 'onChange',
  })
  const { handleSubmit, setValue, setError, watch, formState: { errors, isValid } } = form

  // Keep the parent informed so tabs can be gated and values survive switching steps.
  useEffect(() => { onValidChange(isValid) }, [isValid, onValidChange])
  useEffect(() => {
    const sub = watch((v) => onDraftChange(v as OrgForm))
    return () => sub.unsubscribe()
  }, [watch, onDraftChange])
  const selectedType = watch('type')
  const selectedTemplate = watch('template')
  const name = watch('name')

  // Optional domain: validate format + uniqueness as the user types (debounced).
  const domain = watch('domain') ?? ''
  const domainAllowed = (plan.limits.custom_domain ?? 1) >= 1
  const [domainState, setDomainState] = useState<{ ok: boolean; message: string } | null>(null)
  useEffect(() => {
    const d = domain.trim()
    if (!d || !domainAllowed) { setDomainState(null); return }
    const t = setTimeout(() => {
      orgService.checkDomain(d)
        .then((r) => setDomainState(r.available
          ? { ok: true, message: `${r.domain} is available` }
          : { ok: false, message: 'That domain is already connected to another website' }))
        .catch((err) => setDomainState({ ok: false, message: getErrorMessage(err) }))
    }, 450)
    return () => clearTimeout(t)
  }, [domain, domainAllowed])

  // Live preview of the workspace URL + uniqueness hint (debounced).
  const [slugHint, setSlugHint] = useState<{ available: boolean; slug: string } | null>(null)
  useEffect(() => {
    const trimmed = name.trim()
    if (trimmed.length < 2) { setSlugHint(null); return }
    const t = setTimeout(() => {
      orgService.checkSlug(trimmed).then(setSlugHint).catch(() => setSlugHint(null))
    }, 350)
    return () => clearTimeout(t)
  }, [name])

  const createMutation = useMutation({
    mutationFn: (v: OrgForm) =>
      orgService.createOrg({
        name: v.name.trim(),
        business_type: v.type,
        plan: plan.key,
        ...(domainAllowed && v.domain?.trim() ? { domain: v.domain.trim() } : {}),
        template_slug: v.template as TemplateSlug,
      }),
    onSuccess: async (created) => {
      if (!created?.id) {
        toast.show({ message: 'Could not create organization', description: 'Unexpected server response. Please try again.', variant: 'error' })
        return
      }
      const { site, ...newOrg } = created
      qc.invalidateQueries({ queryKey: ['org', 'current'] })
      qc.invalidateQueries({ queryKey: ['orgs'] })
      qc.invalidateQueries({ queryKey: ['sites'] })
      setOrg(newOrg as Organization)
      // Enterprise has no checkout: tell the super admin. The Billing page can resend if this fails.
      if (plan.action === 'contact_sales') orgService.requestSales().catch(() => {
        toast.show({ message: 'Could not send your Enterprise request', description: 'Send it again from Settings → Billing.', variant: 'error' })
      })
      if (site) setActiveSite(site)
      if (user) setUser({ ...user, org_id: newOrg.id, org_role: 'owner' })
      onComplete(newOrg as Organization, site ?? null, form.getValues('template') as TemplateSlug)
    },
    onError: (err) => {
      const message = getErrorMessage(err)
      // Uniqueness conflicts belong on the field, everything else in a toast.
      if (/domain/i.test(message)) {
        setError('domain', { message })
      } else if (/already (taken|exists)/i.test(message)) {
        setError('name', { message: 'That name is already in use. Try a different one.' })
      } else {
        toast.show({ message: 'Could not create organization', description: message, variant: 'error' })
      }
    },
  })

  return (
    <form id={WORKSPACE_FORM_ID} onSubmit={handleSubmit((v) => {
      if (domainAllowed && v.domain?.trim() && domainState && !domainState.ok) {
        setError('domain', { message: domainState.message })
        return
      }
      createMutation.mutate(v)
    })} className="space-y-6" noValidate>
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Set up your workspace
          </h2>
          <button type="button" onClick={onBack} className="font-body text-xs text-[var(--lito-teal)] underline">
            {plan.name} plan · change
          </button>
        </div>
        <p className="font-body text-sm text-[var(--text-muted)]">
          We create your organization and first website together. You can change everything later.
        </p>
      </div>

      <div className="space-y-1">
        <FormInput
          name="name"
          control={form.control}
          label="Organization name"
          placeholder="e.g. Lito Creative Studio"
          required
          autoFocus
        />
        {existingOrg && (
          <p className="text-xs font-body text-[var(--text-muted)]">
            You already have a workspace — saving updates it instead of creating another one.
          </p>
        )}
        {slugHint && !errors.name && !existingOrg && (
          <p className="text-xs font-body text-[var(--text-muted)]">
            Workspace URL: <span className="font-medium">{slugHint.slug}</span>
            {!slugHint.available && ' (name already used — a unique suffix was added)'}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <FormInput
          name="domain"
          control={form.control}
          label={domainAllowed ? 'Website domain (optional)' : 'Website domain'}
          placeholder={domainAllowed ? 'www.yourbrand.com' : slugHint?.slug ?? 'Generated from your organization name'}
          disabled={!domainAllowed}
          hint={domainAllowed
            ? "Leave empty if you don't have one yet — you can connect a domain later. It is connected once your paid plan is active."
            : `Custom domains start at the Core plan. On ${plan.name} your website name is generated from your organization name.`}
        />
        {domainState && !errors.domain && (
          <p className={['text-xs font-body', domainState.ok ? 'text-[var(--s-success)]' : 'text-[var(--s-danger)]'].join(' ')} role={domainState.ok ? undefined : 'alert'}>
            {domainState.message}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label className="cms-label">
          Organization type <span className="text-[var(--s-danger)] ml-0.5">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ORG_TYPES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setValue('type', t.value, { shouldValidate: true })}
              className={[
                'p-3 rounded-xl border-2 text-center transition-all text-sm font-body',
                selectedType === t.value
                  ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10 text-[var(--lito-teal)]'
                  : 'border-[var(--lito-border)] text-[var(--text-muted)] hover:border-[var(--lito-teal)]/40',
              ].join(' ')}
            >
              <div className="mb-1 flex items-center justify-center"><BlockIcon name={t.icon} size={20} /></div>
              <div className="text-xs leading-tight">{t.label}</div>
            </button>
          ))}
        </div>
        {errors.type && (
          <p className="text-xs text-[var(--s-danger)] font-body" role="alert">{errors.type.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <label className="cms-label">
          Starting template <span className="text-[var(--s-danger)] ml-0.5">*</span>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {TEMPLATES.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setValue('template', t.value, { shouldValidate: true })}
              className={[
                'p-3 rounded-xl border-2 text-left transition-all',
                selectedTemplate === t.value
                  ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10'
                  : 'border-[var(--lito-border)] hover:border-[var(--lito-teal)]/40',
              ].join(' ')}
            >
              <div className="mb-1 flex items-center justify-center text-[var(--text-secondary)]"><BlockIcon name={t.preview} size={22} /></div>
              <div className="font-body text-sm font-semibold text-[var(--text-primary)]">{t.label}</div>
              <div className="font-body text-[11px] text-[var(--text-muted)] mt-0.5 leading-tight">{t.description}</div>
            </button>
          ))}
        </div>
        {errors.template && (
          <p className="text-xs text-[var(--s-danger)] font-body" role="alert">{errors.template.message}</p>
        )}
      </div>

      <Button skin="cms"
        type="submit"
        className="w-full"
        rightIcon={<ArrowRight className="w-4 h-4" />}
        loading={createMutation.isPending}
        disabled={createMutation.isPending}
      >
        {existingOrg ? 'Save workspace & continue' : 'Create workspace & continue'}
      </Button>
    </form>
  )
}

// ── Step 3: Setup Checklist ───────────────────────────────────────────────────

const CHECKLIST_LS_KEY = 'lito_onboarding_tasks'

function SetupChecklistStep({ onDone }: { onDone: () => void }) {
  const [checked, setChecked] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_LS_KEY)
      if (raw) return new Set<string>(JSON.parse(raw) as string[])
    } catch { /* ignore */ }
    return new Set<string>()
  })
  const navigate = useNavigate()

  // Persist to localStorage immediately on every change
  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_LS_KEY, JSON.stringify([...checked]))
    } catch { /* quota exceeded — silently skip */ }
  }, [checked])

  // Persist to Supabase user_metadata with 1.5 s debounce
  // Failure is non-critical — localStorage is the primary source of truth.
  useEffect(() => {
    const id = setTimeout(() => {
      void authService.updateProfile({ onboarding_tasks: [...checked] }).catch(() => {
        // silently ignore — localStorage already has the state
      })
    }, 1_500)
    return () => clearTimeout(id)
  }, [checked])

  const toggle = (id: string) =>
    setChecked(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <div className="w-12 h-12 rounded-2xl bg-[var(--lito-teal)]/10 flex items-center justify-center mb-4">
          <LayoutGrid className="w-6 h-6 text-[var(--lito-teal)]" />
        </div>
        <h2 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
          You're all set! 🎉
        </h2>
        <p className="font-body text-sm text-[var(--text-muted)]">
          Here's what to do next to launch your website.
        </p>
      </div>

      <div className="space-y-2">
        {CHECKLIST_ITEMS.map((item) => (
          <div
            key={item.id}
            role="checkbox"
            aria-checked={checked.has(item.id)}
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') toggle(item.id) }}
            className={[
              'flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer group',
              checked.has(item.id)
                ? 'border-[var(--lito-teal)]/40 bg-[var(--lito-teal)]/5 opacity-60'
                : 'border-[var(--lito-border)] hover:border-[var(--lito-teal)]/40 bg-[var(--cms-surface-2)]',
            ].join(' ')}
            onClick={() => toggle(item.id)}
          >
            <div className="flex items-center gap-3">
              <div className={[
                'w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all flex-shrink-0',
                checked.has(item.id)
                  ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]'
                  : 'border-[var(--lito-border)]',
              ].join(' ')}>
                {checked.has(item.id) && <CheckCircle2 className="w-3 h-3 text-white" />}
              </div>
              <span className="text-[var(--cms-icon)] w-4 h-4">{item.icon}</span>
              <span className={[
                'font-body text-sm',
                checked.has(item.id) ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]',
              ].join(' ')}>
                {item.label}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); navigate(item.route) }}
              className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-xs text-[var(--lito-teal)] font-body transition-opacity"
            >
              Go <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between pt-2">
        <p className="font-body text-xs text-[var(--text-muted)]">
          {checked.size} of {CHECKLIST_ITEMS.length} completed
        </p>
        <Button skin="cms" rightIcon={<Rocket className="w-4 h-4" />} onClick={onDone}>
          Go to Dashboard
        </Button>
      </div>
    </div>
  )
}

// ── Main Onboarding Page ──────────────────────────────────────────────────────

export default function OnboardingPage() {
  const [step, setStep] = useState(1)
  const [plan, setPlan] = useState<PlanOption | null>(null)
  const [draft, setDraft] = useState<OrgForm | null>(null)
  const [workspaceValid, setWorkspaceValid] = useState(false)
  const [workspaceDone, setWorkspaceDone] = useState(false)
  const navigate = useNavigate()

  /**
   * Tab rules: going back is always allowed; going forward needs the CURRENT step complete.
   *   1 → 2: a plan is chosen.   2 → 3: workspace saved, or (form valid → it is submitted by the click).
   */
  const canOpen = (n: number): boolean => {
    if (n <= step) return true
    if (n >= 2 && !plan) return false
    if (n === 3 && step === 2) return workspaceDone || workspaceValid
    if (n === 3 && step === 1) return workspaceDone
    return true
  }
  const goTo = (n: number) => {
    if (n === step || !canOpen(n)) return
    // Forward from the workspace form without saving yet → submit it (shows field errors if any); it advances on success.
    if (step === 2 && n === 3 && !workspaceDone) {
      (document.getElementById(WORKSPACE_FORM_ID) as HTMLFormElement | null)?.requestSubmit()
      return
    }
    setStep(n)
  }

  const handleWorkspaceCreated = (_org: Organization, site: Site | null, template: TemplateSlug) => {
    setWorkspaceDone(true)
    // A real template → offer AI content generation; otherwise straight to the checklist.
    if (site && template !== 'blank') {
      navigate(`/onboarding/generate?siteId=${site.id}&template=${template}`)
    } else {
      setStep(3)
    }
  }
  // Paid plan not active yet → payment is the LAST step; otherwise straight to the dashboard.
  const handleDone = async () => navigate(await resolveAfterOnboarding(), { replace: true })

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto bg-[var(--cms-main-bg)] px-4 py-12 flex">
      {/* m-auto centers when short, and lets the page scroll from the top when tall */}
      <div className={['w-full m-auto', step === 1 ? 'max-w-6xl' : 'max-w-xl'].join(' ')}>
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-2 mb-2">
            <Globe className="w-6 h-6 text-[var(--lito-gold)]" />
            <span className="font-display text-xl font-bold text-[var(--text-primary)]">Lito Studio</span>
          </div>
          <p className="font-body text-sm text-[var(--text-muted)]">Let's get you set up in a few steps</p>
        </div>

        <div className="cms-card p-8">
          <StepIndicator step={step} total={3} onSelect={goTo} canOpen={canOpen} />
          <div className="flex gap-2 mb-6 text-xs font-body" role="tablist" aria-label="Onboarding steps">
            {[
              { n: 1, icon: <Star className="w-3 h-3" />,      label: 'Plan' },
              { n: 2, icon: <Building2 className="w-3 h-3" />, label: 'Workspace' },
              { n: 3, icon: <Layers className="w-3 h-3" />,    label: 'Setup' },
            ].map(({ n, icon, label }) => {
              const open = canOpen(n)
              return (
                <button key={n} type="button" role="tab" aria-selected={step === n} aria-disabled={!open} disabled={!open}
                  title={open ? undefined : 'Complete the current step first'}
                  onClick={() => goTo(n)}
                  className={[
                    'flex items-center gap-1 px-2 py-1 rounded-full transition-all',
                    step === n ? 'bg-[var(--lito-gold)]/10 text-[var(--lito-gold-deep)]' : 'text-[var(--text-muted)]',
                    open && step !== n ? 'hover:bg-[var(--cms-surface-3)] cursor-pointer' : '',
                    !open ? 'opacity-50 cursor-not-allowed' : '',
                  ].join(' ')}>
                  {icon}<span>{label}</span>
                </button>
              )
            })}
          </div>

          {step !== 1 && plan && !plan.is_free && (
            <p role="status" className="mb-4 rounded-lg border border-[var(--lito-border)] bg-[var(--lito-gold)]/10 px-3 py-2 font-body text-xs text-[var(--text-secondary)]">
              {plan.action === 'contact_sales'
                ? `${plan.name}: waiting for sales confirmation. Your workspace uses the Free features until our team confirms it.`
                : `${plan.name}: you pay at the last step. Your workspace uses the Free features until the payment is confirmed.`}
            </p>
          )}
          {step === 1 && <PlanStep selected={plan} onSelect={(p) => { setPlan(p); setStep(2) }} />}
          {step === 2 && plan && <CreateWorkspaceStep plan={plan} draft={draft} onDraftChange={setDraft} onValidChange={setWorkspaceValid} onBack={() => setStep(1)} onComplete={handleWorkspaceCreated} />}
          {step === 3 && <SetupChecklistStep onDone={handleDone} />}
        </div>
      </div>
    </div>
  )
}
