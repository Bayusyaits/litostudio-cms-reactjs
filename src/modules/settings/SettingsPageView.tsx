import { useCustomDomain } from '@/hooks/useCustomDomain'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Building2, Globe, Moon, Sun, Monitor, Check, AlertCircle, Layout, Palette, Phone, ImageIcon, Lock,
  Smartphone, Tablet, ShieldCheck, Trash2,
} from 'lucide-react'
import type { Organization, Site } from '@litostudio/ui-cms'
import type { Theme } from '@litostudio/ui-cms'
import { PhoneNumberManager } from '@litostudio/ui-cms'
import { ThemePreview } from '@/components/molecules/ThemePreview'
import { ImageUploader } from '@litostudio/ui-cms'
import type { TrustedDevice } from '@/services/devices.service'
import { ThemeColorsCard } from './ThemeColorsCard'
import { formatDateTime } from '@litostudio/ui-cms'
import { SignInHistory } from './SignInHistory'

type ColorMode = 'light' | 'dark' | 'system'

// ── Schemas ───────────────────────────────────────────────────────────────────

const orgSchema = z.object({
  name: z.string().min(1, 'Name is required').max(80),
})

const siteSchema = z.object({
  name:   z.string().min(1, 'Site name is required').max(200),
  domain: z.string().max(253).optional(),
})

type OrgValues  = z.infer<typeof orgSchema>
type SiteValues = z.infer<typeof siteSchema>

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  /** Which Settings tab is shown. */
  section: 'general' | 'design' | 'security'
  org:             Organization | null
  activeSite:      Site | null
  colorMode:       ColorMode
  onSetColorMode:  (mode: ColorMode) => void
  onSaveOrg:       (payload: { name?: string; settings?: Record<string, unknown> }) => void
  onSaveSite:      (payload: { name?: string; domain?: string; settings?: Record<string, unknown> }) => void
  saving:          boolean
  saveError:       string | null
  saveSuccess:     boolean
  // Theme
  themes:          Theme[]
  activeThemeId:   string | null
  onApplyTheme:    (id: string) => void
  applyingTheme:   boolean
  // Branding / logos
  logoUrl:         string | null
  darkLogoUrl:     string | null
  onSaveBranding:  (payload: { logo_url: string | null; dark_logo_url: string | null }) => Promise<void>
  savingBranding:  boolean
  /**
   * Whether the current user may edit Organization / Website / Branding —
   * all three are admin+-gated on the backend. Non-admins see disabled
   * controls with an explanatory note rather than a 403 after Save. See
   * cms-settings-rbac-audit-2026-08-27.md §9 Phase 4.
   */
  canEdit: boolean
  /** Organization name and settings are owner-only in the API. */
  canEditOrg: boolean
  // ── Devices & Sessions (/senior-security Stage 2) ──────────────────────────
  // Every signed-in user can manage their OWN devices regardless of
  // canEdit/org role — this is personal account security, not an
  // org-admin-gated setting.
  devices: TrustedDevice[]
  devicesLoading: boolean
  onTrustDevice: (id: string) => void
  onRemoveDevice: (id: string) => void
  devicesActionError: string | null
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionCard({ icon: Icon, title, description, children }: {
  icon: React.ElementType; title: string; description: string; children: React.ReactNode
}) {
  return (
    <div className="cms-card mb-5 overflow-hidden">
      <div className="px-6 pt-[18px] pb-3.5 border-b border-[var(--lito-border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[rgba(17,17,17,0.06)] flex items-center justify-center shrink-0">
            <Icon size={15} className="text-[var(--text-muted)]" />
          </div>
          <div>
            <h2 className="font-body text-sm font-medium text-[var(--text-muted)]">{title}</h2>
            <p className="font-body text-[11px] text-[var(--text-muted)] mt-px">{description}</p>
          </div>
        </div>
      </div>
      <div className="px-6 py-5">{children}</div>
    </div>
  )
}

/** Shown above a disabled fieldset for non-admins — matches the task's
 *  "Contact store owner to modify settings" wording. */
function RestrictedNote() {
  return (
    <p className="font-body text-[11px] text-[var(--text-muted)] mb-3 flex items-center gap-1.5">
      <Lock size={11} aria-hidden="true" />
      Contact store owner to modify settings
    </p>
  )
}

/** Relative "last active" label — good enough for a device list, not a full i18n date lib. */
function fmtRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

function DeviceTypeIcon({ type }: { type: string | null }) {
  const size = 15
  if (type === 'mobile') return <Smartphone size={size} aria-hidden="true" />
  if (type === 'tablet') return <Tablet size={size} aria-hidden="true" />
  return <Monitor size={size} aria-hidden="true" />
}

function FormRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-6 items-start mb-[18px] [grid-template-columns:200px_1fr]">
      <div>
        <div className="font-body text-[13px] font-medium text-[var(--text-muted)]">{label}</div>
        {hint && (
          <div className="font-body text-[11px] text-[var(--text-muted)] mt-0.5">{hint}</div>
        )}
      </div>
      <div>{children}</div>
    </div>
  )
}

// ── Theme picker ──────────────────────────────────────────────────────────────

function ThemePicker({ themes, activeThemeId, onApply, applying }: {
  themes:        Theme[]
  activeThemeId: string | null
  onApply:       (id: string) => void
  applying:      boolean
}) {
  if (themes.length === 0) {
    return (
      <div className="flex items-center gap-2 px-3.5 py-3 rounded-lg border border-dashed border-[var(--lito-border)] bg-[var(--cms-surface-3)] font-body text-xs text-[var(--text-muted)]">
        <Palette size={14} aria-hidden="true" />
        No themes available — add themes in the Themes module.
      </div>
    )
  }

  return (
    <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">
      {themes.map((theme) => {
        const isActive = theme.id === activeThemeId
        return (
          <button
            key={theme.id}
            type="button"
            onClick={() => !isActive && !applying && onApply(theme.id)}
            aria-pressed={isActive}
            disabled={applying && !isActive}
            title={theme.description ?? theme.name}
            className={`flex flex-col gap-0 rounded-lg overflow-hidden text-left border-2 border-solid bg-[var(--cms-surface-2)] transition-[border-color] duration-150 p-0 ${
              isActive
                ? 'border-[var(--lito-gold)] cursor-default'
                : applying
                ? 'border-[var(--lito-border)] cursor-wait opacity-50'
                : 'border-[var(--lito-border)] cursor-pointer'
            }`}
          >
            {/* Preview image */}
            <div className="h-20 bg-[var(--cms-surface-3)] relative overflow-hidden shrink-0">
              {theme.preview_image ? (
                <img
                  src={theme.preview_image}
                  alt={theme.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <ThemePreview templateSlug={theme.template_slug} />
              )}
              {isActive && (
                <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[var(--lito-gold)] flex items-center justify-center">
                  <Check size={11} color="#fff" aria-hidden="true" />
                </div>
              )}
            </div>

            {/* Info */}
            <div className="px-2.5 py-2 flex-1">
              <div className={`font-body text-xs font-semibold mb-0.5 ${isActive ? 'text-[var(--lito-gold-deep)]' : 'text-[var(--text-primary)]'}`}>
                {theme.name}
              </div>
              {theme.description && (
                <div className="font-body text-[10px] text-[var(--text-muted)] leading-[1.4] line-clamp-2">
                  {theme.description}
                </div>
              )}
              <div className="mt-1.5">
                {isActive ? (
                  <span className="font-body text-[10px] font-medium text-[var(--lito-gold-deep)] flex items-center gap-[3px]">
                    <Check size={10} aria-hidden="true" /> Active
                  </span>
                ) : (
                  <span className="font-body text-[10px] text-[var(--lito-teal)]">
                    Click to apply
                  </span>
                )}
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}

// ── Color mode constants ──────────────────────────────────────────────────────

const COLOR_MODE_OPTIONS: { value: ColorMode; label: string; icon: React.ElementType }[] = [
  { value: 'light',  label: 'Light',  icon: Sun },
  { value: 'dark',   label: 'Dark',   icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

// ── Main view ─────────────────────────────────────────────────────────────────

export function SettingsPageView({
  section, org, activeSite, colorMode, onSetColorMode,
  onSaveOrg, onSaveSite, saving, saveError, saveSuccess,
  themes, activeThemeId, onApplyTheme, applyingTheme,
  logoUrl, darkLogoUrl, onSaveBranding, savingBranding,
  canEdit, canEditOrg,
  devices, devicesLoading, onTrustDevice, onRemoveDevice, devicesActionError,
}: Props) {
  // ── Local branding state — initialised from server props ─────────────────
  const [localLogoUrl, setLocalLogoUrl]         = useState<string | null>(logoUrl)
  const [localDarkLogoUrl, setLocalDarkLogoUrl] = useState<string | null>(darkLogoUrl)
  const [brandingError, setBrandingError]       = useState<string | null>(null)
  const [brandingSaved, setBrandingSaved]       = useState(false)

  // Re-sync when props load (first render may be before query resolves)
  useEffect(() => { setLocalLogoUrl(logoUrl) },     [logoUrl])
  useEffect(() => { setLocalDarkLogoUrl(darkLogoUrl) }, [darkLogoUrl])

  async function handleSaveBranding() {
    setBrandingError(null)
    try {
      await onSaveBranding({ logo_url: localLogoUrl, dark_logo_url: localDarkLogoUrl })
      setBrandingSaved(true)
      setTimeout(() => setBrandingSaved(false), 2500)
    } catch (e: unknown) {
      setBrandingError(e instanceof Error ? e.message : 'Failed to save branding')
    }
  }
  const orgForm = useForm<OrgValues>({
    resolver: zodResolver(orgSchema),
    mode: 'onChange',
    defaultValues: { name: org?.name ?? '' },
  })

  const canUseDomain = useCustomDomain()
  const siteForm = useForm<SiteValues>({
    resolver: zodResolver(siteSchema),
    mode: 'onChange',
    defaultValues: { name: activeSite?.name ?? '', domain: activeSite?.domain ?? '' },
  })

  // Sync forms when props change (e.g. after save or site switch)
  useEffect(() => {
    orgForm.reset({ name: org?.name ?? '' })
  }, [org?.name])   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    siteForm.reset({ name: activeSite?.name ?? '', domain: activeSite?.domain ?? '' })
  }, [activeSite?.id, activeSite?.name, activeSite?.domain])   // eslint-disable-line react-hooks/exhaustive-deps

  function handleSaveSite(v: SiteValues) {
    const existing = (activeSite?.settings ?? {}) as Record<string, unknown>
    onSaveSite({ name: v.name, domain: canUseDomain ? v.domain || undefined : undefined, settings: existing })
  }

  return (
    <div className="px-8 pb-8 max-w-[760px]">

      {/* Feedback banners */}
      {saveSuccess && (
        <div className="flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-md bg-[var(--s-pub-bg)] border border-[rgba(26,74,90,0.2)] text-xs font-body text-[var(--s-pub-fg)]">
          <Check size={14} aria-hidden="true" /> Changes saved successfully
        </div>
      )}
      {saveError && (
        <div className="flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-md bg-[var(--cms-danger-bg)] border border-[rgba(163,48,40,0.2)] text-xs font-body text-[var(--cms-danger)]">
          <AlertCircle size={14} aria-hidden="true" /> {saveError}
        </div>
      )}

      {section === 'general' && (<>
      {/* ── Organization ── */}
      <SectionCard icon={Building2} title="Organization" description="General information about your organization">
        {!canEditOrg && <RestrictedNote />}
        <form onSubmit={orgForm.handleSubmit(v => onSaveOrg({ name: v.name }))} noValidate>
          <fieldset disabled={!canEditOrg} className={!canEditOrg ? 'opacity-60' : undefined}>
            <FormRow label="Organization name" hint="The display name for your workspace">
              <div>
                <input
                  {...orgForm.register('name')}
                  type="text"
                  className="cms-input h-[34px]"
                  placeholder="e.g. Lito Studio"
                  aria-invalid={!!orgForm.formState.errors.name}
                />
                {orgForm.formState.errors.name && (
                  <p role="alert" className="mt-1 text-[11px] text-[var(--s-danger)] font-body">
                    {orgForm.formState.errors.name.message}
                  </p>
                )}
              </div>
            </FormRow>
            <FormRow label="Plan" hint="Your current subscription tier">
              <span className="status-badge capitalize text-[var(--lito-teal)] bg-[rgba(26,74,90,0.10)]">
                {org?.plan ?? 'Free'}
              </span>
            </FormRow>
            <div className="flex justify-end mt-2">
              <button
                type="submit"
                disabled={saving || !orgForm.formState.isDirty || !orgForm.formState.isValid}
                className="cms-btn cms-btn-primary cms-btn-sm"
              >
                {saving ? 'Saving…' : 'Save organization'}
              </button>
            </div>
          </fieldset>
        </form>
      </SectionCard>

      {/* ── Website ── */}
      {activeSite && (
        <SectionCard icon={Globe} title="Website" description="Settings for the currently active website">
          {!canEdit && <RestrictedNote />}
          <form onSubmit={siteForm.handleSubmit(handleSaveSite)} noValidate>
            <fieldset disabled={!canEdit} className={!canEdit ? 'opacity-60' : undefined}>
              <FormRow label="Site name" hint="Internal display name for this website">
                <div>
                  <input
                    {...siteForm.register('name')}
                    type="text"
                    className="cms-input h-[34px]"
                    placeholder="e.g. Lito Studio Photography"
                    aria-invalid={!!siteForm.formState.errors.name}
                  />
                  {siteForm.formState.errors.name && (
                    <p role="alert" className="mt-1 text-[11px] text-[var(--s-danger)] font-body">
                      {siteForm.formState.errors.name.message}
                    </p>
                  )}
                </div>
              </FormRow>

              <FormRow label="Domain" hint={!canUseDomain ? 'Custom domains are included from the Core plan. Your website name is generated for you.' : !activeSite?.domain && activeSite?.display_domain ? `${activeSite.display_domain} is added but not connected yet — finish DNS setup in Domains.` : 'The primary domain for this website'}>
                {canUseDomain ? (
                  <input
                    {...siteForm.register('domain')}
                    type="text"
                    className="cms-input h-[34px]"
                    placeholder={activeSite?.display_domain ?? 'e.g. litostudio.id'}
                  />
                ) : (
                  <input type="text" className="cms-input h-[34px] opacity-60 cursor-not-allowed" value={activeSite.domain ?? activeSite.slug} disabled readOnly />
                )}
              </FormRow>

              <FormRow label="Site ID" hint="Read-only unique identifier">
                <input
                  type="text"
                  className="cms-input h-[34px] opacity-60 cursor-default font-mono text-[11px]"
                  value={activeSite.id}
                  readOnly
                />
              </FormRow>

              <div className="flex justify-end mt-2">
                <button
                  type="submit"
                  disabled={saving || !siteForm.formState.isDirty || !siteForm.formState.isValid}
                  className="cms-btn cms-btn-primary cms-btn-sm"
                >
                  {saving ? 'Saving…' : 'Save website'}
                </button>
              </div>
            </fieldset>
          </form>
        </SectionCard>
      )}

      {/* ── Appearance ── */}
      <SectionCard icon={Moon} title="Appearance" description="Choose your preferred colour mode for the CMS">
        <div className="flex gap-2.5">
          {COLOR_MODE_OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = colorMode === value
            return (
              <button
                key={value}
                type="button"
                onClick={() => onSetColorMode(value)}
                aria-pressed={active}
                className={`flex flex-col items-center gap-2 px-5 py-3.5 rounded-lg border-[1.5px] border-solid cursor-pointer flex-1 transition-all duration-[180ms] ${
                  active
                    ? 'border-[var(--lito-ink)] bg-[var(--lito-ink)]'
                    : 'border-[var(--lito-border)] bg-transparent'
                }`}
              >
                <Icon size={20} className={active ? 'text-[var(--lito-cream)]' : 'text-[var(--text-muted)]'} aria-hidden="true" />
                <span className={`font-body text-xs font-medium ${active ? 'text-[var(--lito-cream)]' : 'text-[var(--text-muted)]'}`}>
                  {label}
                </span>
                {active && (
                  <div className="w-4 h-4 rounded-full bg-[var(--lito-gold)] flex items-center justify-center">
                    <Check size={9} color="#111" strokeWidth={3} aria-hidden="true" />
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </SectionCard>

      {/* ── Danger zone ── */}
      <div className="cms-card border border-[rgba(163,48,40,0.25)] overflow-hidden">
        <div className="px-6 pt-[18px] pb-3.5 border-b border-[rgba(163,48,40,0.15)]">
          <h2 className="font-body text-sm font-medium text-[var(--cms-danger)]">Danger zone</h2>
          <p className="font-body text-[11px] text-[var(--text-muted)] mt-px">
            Irreversible actions — proceed with caution
          </p>
        </div>
        <div className="px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <div className="font-body text-[13px] font-medium text-[var(--text-muted)]">
              Delete this website
            </div>
            <div className="font-body text-[11px] text-[var(--text-muted)]">
              Permanently removes the website and all its content
            </div>
          </div>
          <button
            type="button"
            disabled={!activeSite}
            className={`px-4 py-[7px] rounded-full bg-[var(--cms-danger-bg)] text-[var(--cms-danger)] border border-[rgba(163,48,40,0.25)] text-xs font-medium cursor-pointer font-body whitespace-nowrap ${!activeSite ? 'opacity-40' : ''}`}
          >
            Delete website
          </button>
        </div>
      </div>
      </>)}

      {section === 'design' && (<>
      {/* ── Template / Theme ── */}
      {activeSite && (
        <SectionCard
          icon={Layout}
          title="Template & Theme"
          description="Select the active template. Controls the block editor's default page structure and the website's visual design."
        >
          <div className="mb-2.5">
            <p className="font-body text-xs text-[var(--text-muted)] mb-3">
              Clicking a theme below activates it instantly — no save button needed.
              The block editor will use this template's defaults when opening empty pages.
              Manage full theme settings (colours, fonts, logo) in the{' '}
              <a href="/themes" className="text-[var(--lito-teal)] underline">
                Themes module
              </a>.
            </p>
            <ThemePicker
              themes={themes}
              activeThemeId={activeThemeId}
              onApply={onApplyTheme}
              applying={applyingTheme}
            />
          </div>

          {activeThemeId && (
            <div className="mt-2.5 px-3 py-2 rounded-md border border-[rgba(26,74,90,0.2)] bg-[rgba(26,74,90,0.06)] font-body text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
              <Check size={11} className="text-[var(--lito-teal)] shrink-0" aria-hidden="true" />
              Active theme slug is used as the editor template for page defaults.
            </div>
          )}
        </SectionCard>
      )}

      {/* ── Branding / Logos ── */}
      {activeSite && (
        <SectionCard
          icon={ImageIcon}
          title="Branding"
          description="Upload a colour logo (for light/transparent backgrounds) and a white logo (for dark backgrounds)"
        >
          {brandingError && (
            <div className="flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-md bg-[var(--cms-danger-bg)] border border-[rgba(163,48,40,0.2)] text-xs font-body text-[var(--cms-danger)]">
              <AlertCircle size={14} aria-hidden="true" /> {brandingError}
            </div>
          )}
          {brandingSaved && (
            <div className="flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-md bg-[var(--s-pub-bg)] border border-[rgba(26,74,90,0.2)] text-xs font-body text-[var(--s-pub-fg)]">
              <Check size={14} aria-hidden="true" /> Branding saved
            </div>
          )}
          {!canEdit && <RestrictedNote />}

          <fieldset disabled={!canEdit} className={!canEdit ? 'opacity-60' : undefined}>
            <FormRow
              label="Logo — colour"
              hint="Used when the header/footer background is white or transparent. Typically a full-colour version of your logo."
            >
              <ImageUploader
                value={localLogoUrl}
                onChange={setLocalLogoUrl}
                folder="branding"
                previewFit="contain"
                disabled={!canEdit}
              />
            </FormRow>

            <FormRow
              label="Logo — white"
              hint="Used when the header/footer background is dark or a non-white colour. Must be a white/light logo."
            >
              <div className="rounded-lg overflow-hidden">
                <div className="p-2 rounded-t-lg bg-[#1a1a1a]">
                  <ImageUploader
                    value={localDarkLogoUrl}
                    onChange={setLocalDarkLogoUrl}
                    folder="branding"
                    previewFit="contain"
                    disabled={!canEdit}
                  />
                </div>
                <p className="font-body text-[11px] text-[var(--text-muted)] mt-1">
                  Preview shown on dark background so you can verify visibility.
                </p>
              </div>
            </FormRow>

            <div className="flex justify-end mt-1">
              <button
                type="button"
                onClick={handleSaveBranding}
                disabled={savingBranding}
                className="cms-btn cms-btn-primary cms-btn-sm"
              >
                {savingBranding ? 'Saving…' : 'Save branding'}
              </button>
            </div>
          </fieldset>
        </SectionCard>
      )}

      {/* ── Theme colors ── */}
      {activeSite && <ThemeColorsCard key={activeSite.id} siteId={activeSite.id} canEdit={canEdit} />}
      </>)}

      {section === 'security' && (<>
      {/* ── Phone number + WhatsApp verification ── */}
      <SectionCard
        icon={Phone}
        title="Phone Number"
        description="Add and verify a phone number for WhatsApp notifications and bookings"
      >
        <PhoneNumberManager />
      </SectionCard>

      {/* ── Devices & Sessions (/senior-security Stage 2) ── */}
      <SectionCard
        icon={ShieldCheck}
        title="Devices & Sessions"
        description="Devices that have signed in to your account. Remove any you don't recognize."
      >
        {devicesActionError && (
          <p role="alert" className="mb-3 text-[11px] text-[var(--s-danger)] font-body">{devicesActionError}</p>
        )}
        {devicesLoading ? (
          <p className="font-body text-xs text-[var(--text-muted)]">Loading devices…</p>
        ) : devices.length === 0 ? (
          <p className="font-body text-xs text-[var(--text-muted)]">No devices recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--lito-border)]">
            {devices.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[rgba(17,17,17,0.06)] flex items-center justify-center shrink-0 text-[var(--text-muted)]">
                    <DeviceTypeIcon type={d.device_type} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-body text-[13px] font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                      <span className="truncate">{d.device_name ?? `${d.browser ?? 'Unknown'} on ${d.operating_system ?? 'Unknown'}`}</span>
                      {d.is_current && (
                        <span className="status-badge text-[var(--lito-teal)] bg-[rgba(26,74,90,0.10)] shrink-0">This device</span>
                      )}
                      {d.trusted_at && (
                        <span className="status-badge text-[var(--lito-teal)] bg-[rgba(26,74,90,0.10)] shrink-0">Trusted</span>
                      )}
                    </div>
                    <div className="font-body text-[11px] text-[var(--text-muted)]">
                      Last active {fmtRelative(d.last_seen_at)} · First seen {formatDateTime(d.first_seen_at)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!d.trusted_at && (
                    <button
                      type="button"
                      onClick={() => onTrustDevice(d.id)}
                      className="cms-btn cms-btn-secondary cms-btn-sm"
                    >
                      Trust
                    </button>
                  )}
                  {!d.is_current && (
                    <button
                      type="button"
                      onClick={() => onRemoveDevice(d.id)}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--cms-danger)] hover:bg-[var(--cms-danger-bg)]"
                      aria-label="Remove device"
                      title="Remove device"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={ShieldCheck}
        title="Sign-in history"
        description="Your recent sign-ins and where they came from, worked out from the IP address. If one is not you, change your password."
      >
        <SignInHistory />
      </SectionCard>
      </>)}
    </div>
  )
}
