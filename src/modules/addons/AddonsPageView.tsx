import { useState } from 'react'
import {
  Puzzle, ToggleLeft, ToggleRight, Settings, ChevronRight,
  Check, AlertCircle, AlertTriangle, Loader2, Tag,
} from 'lucide-react'
import { Select } from '@litostudio/ui-cms'
import type { OrgAddon, Addon } from '@/services/addon.service'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MergedAddon {
  addon: Addon
  orgAddon: OrgAddon | null
}

interface AddonsPageViewProps {
  mergedAddons: MergedAddon[]
  isLoading: boolean
  selectedOrgAddon: OrgAddon | null
  onSelectAddon: (oa: OrgAddon | null) => void
  onInstall: (slug: string) => void
  onToggle: (orgAddonId: string, enabled: boolean) => void
  onSaveSettings: (orgAddonId: string, settings: Record<string, unknown>) => void
  isInstalling: boolean
  isToggling: boolean
  isSavingSettings: boolean
  settingsError: string | null
  settingsSuccess: boolean
  /** Non-blocking heads-up from the last install/toggle/settings-save
   * (2026-07-15, addon-settings-compatibility-plan) — e.g. a "position"
   * clash between two enabled add-ons. Distinct from settingsError, which
   * is a hard 409 that already prevented the save. */
  settingsWarnings: string[]
  /** addon.slug → "Conflicts with X" — proactive badge shown on the
   * catalog card before an admin attempts to enable something that
   * conflicts with an already-enabled add-on. */
  conflictBadgeBySlug: Map<string, string>
  /** addon.slug → price line (null: not known yet). */
  priceBySlug: Map<string, string | null>
}

// ─── Tier badge ───────────────────────────────────────────────────────────────

// 2026-07-25 bug fix (QA audit, Low-Medium #5): these declared
// free/pro/enterprise, but the real `addons.tier` CHECK constraint
// (migrations/020_addons_navigation_language.sql) only allows
// core/builtin/marketplace — only `core` ever matched, so nearly every real
// add-on rendered this badge's unstyled fallback.
function TierBadge({ tier }: { tier: string }) {
  const colors: Record<string, string> = {
    core:        'rgba(148,163,184,0.15)',
    builtin:     'rgba(212,168,83,0.15)',
    marketplace: 'rgba(139,92,246,0.15)',
  }
  const text: Record<string, string> = {
    core:        '#94a3b8',
    builtin:     '#D4A853',
    marketplace: '#8b5cf6',
  }
  return (
    <span
      className="inline-block px-2 py-[2px] rounded text-[10px] font-semibold uppercase tracking-[0.05em] font-body"
      style={{ background: colors[tier] ?? 'rgba(255,255,255,0.07)', color: text[tier] ?? 'var(--text-secondary)' }}
    >
      {tier}
    </span>
  )
}

// ─── Category label ───────────────────────────────────────────────────────────

// 2026-07-25 bug fix (QA audit, Low #6): customer/integration/ui don't exist
// in the database's real seeded categories (migrations/
// 020_addons_navigation_language.sql) — replaced with the 3 real categories
// that were missing labels here (feature, communication, legal), which
// previously rendered as raw lowercase text for real seeded add-ons like
// search (feature), whatsapp_chat (communication), and cookie_consent (legal).
const CATEGORY_LABELS: Record<string, string> = {
  feature:       'Feature',
  marketing:     'Marketing',
  legal:         'Legal',
  communication: 'Communication',
  analytics:     'Analytics',
  content:       'Content',
  ecommerce:     'E-Commerce',
}

// ─── Addon Card ───────────────────────────────────────────────────────────────

interface AddonCardProps {
  item: MergedAddon
  onInstall: () => void
  onToggle: () => void
  onConfigure: () => void
  isInstalling: boolean
  isToggling: boolean
  /** "Conflicts with X" — proactive heads-up, see AddonsPageViewProps. */
  conflictBadge?: string
  price?: string | null
}

function AddonCard({ item, onInstall, onToggle, onConfigure, isInstalling, isToggling, conflictBadge, price }: AddonCardProps) {
  const { addon, orgAddon } = item
  const installed = !!orgAddon
  const enabled = orgAddon?.enabled ?? false

  return (
    <div className={`bg-[var(--cms-card-bg)] rounded-lg p-5 flex flex-col gap-3 transition-[border-color] duration-200 border ${enabled ? 'border-[rgba(212,168,83,0.25)]' : 'border-[var(--lito-border)]'}`}>
      {/* Header row */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 shrink-0 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[var(--lito-border)] flex items-center justify-center text-xl">
          {addon.icon ?? <Puzzle size={18} className="opacity-50" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-[var(--font-heading)] text-sm font-semibold text-[var(--text-primary)]">
              {addon.name}
            </span>
            <TierBadge tier={addon.tier} />
          </div>
          <div className="flex items-center gap-1.5 mt-[3px]">
            <Tag size={10} className="text-[var(--text-secondary)] shrink-0" />
            <span className="text-[11px] text-[var(--text-secondary)] font-body">
              {CATEGORY_LABELS[addon.category] ?? addon.category}
            </span>
          </div>
        </div>

        {/* 2026-07-25 bug fix (QA audit, High #7): migrations/
            083_addons_catalog_pricing_tier_fix.sql reclassified `blog` and
            `cart` as `core` tier specifically because disabling them breaks
            routing/checkout, and explicitly states "no toggle should be
            exposed for them" — this button rendered regardless of tier
            before. The backend now also rejects a core-tier disable
            server-side (defense in depth), but hiding the toggle here is
            what actually stops an admin from making the mistake. */}
        {installed && addon.tier !== 'core' && (
          <button
            type="button"
            onClick={onToggle}
            disabled={isToggling}
            title={enabled ? 'Disable add-on' : 'Enable add-on'}
            className={`bg-transparent border-none p-1 flex shrink-0 ${isToggling ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            style={{ color: enabled ? '#D4A853' : 'var(--text-secondary)' }}
          >
            {enabled ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
          </button>
        )}
        {installed && addon.tier === 'core' && (
          <span
            title="Core add-ons are always on and required for the site to function"
            className="text-[10px] font-body uppercase tracking-[0.05em] text-[var(--text-secondary)] shrink-0 py-1"
          >
            Always on
          </span>
        )}
      </div>

      {conflictBadge && (
        <span
          className="inline-flex items-center gap-1 self-start px-2 py-[3px] rounded text-[10px] font-medium font-body"
          style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444' }}
        >
          <AlertTriangle size={10} />
          {conflictBadge}
        </span>
      )}

      {addon.description && (
        <p className="font-body text-xs leading-relaxed text-[var(--text-secondary)] m-0">
          {addon.description}
        </p>
      )}

      {price && <p className="font-body text-sm font-semibold text-[var(--text-primary)] m-0 mt-auto">{price}</p>}

      <div className="flex items-center gap-2 mt-1">
        {!installed ? (
          <button
            type="button"
            onClick={onInstall}
            disabled={isInstalling}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-[var(--lito-gold)] bg-transparent text-[#D4A853] font-body text-xs font-medium transition-[background] duration-150 hover:bg-[rgba(212,168,83,0.1)] ${isInstalling ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
          >
            {isInstalling && <Loader2 size={12} className="animate-spin" />}
            Install
          </button>
        ) : (
          <>
            <span className="flex items-center gap-1 font-body text-[11px] text-[#22c55e]">
              <Check size={12} />
              Installed
            </span>
            <button
              type="button"
              onClick={onConfigure}
              className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--lito-border)] bg-transparent text-[var(--text-secondary)] font-body text-[11px] cursor-pointer transition-[border-color,color] duration-150 hover:border-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Settings size={11} />
              Configure
              <ChevronRight size={10} />
            </button>
          </>
        )}
      </div>
    </div>
  )
}

// ─── Settings Panel ───────────────────────────────────────────────────────────

interface SettingsPanelProps {
  orgAddon: OrgAddon
  onClose: () => void
  onSave: (settings: Record<string, unknown>) => void
  isSaving: boolean
  error: string | null
  success: boolean
  warnings: string[]
}

// Bug fix (2026-07-15, addon-settings-compatibility-plan): `settings_schema`
// is real JSON Schema — `{"type":"object","properties":{...}}` — for every
// seeded add-on with configurable settings (verified against every row in
// migrations/020_addons_navigation_language.sql). The old code cast the
// whole schema object to a flat key→{type,label,default} map and iterated
// its own top-level keys directly (Object.entries(schema)), which for a
// real schema produces a bogus `["properties", {...}]` entry whose
// `.default` resolves to a nested field's own sub-schema object — exactly
// the shape React rejected with "Objects are not valid as a React child".
// Reading `schema.properties` instead is the fix.
function SettingsPanel({ orgAddon, onClose, onSave, isSaving, error, success, warnings }: SettingsPanelProps) {
  const rawSchema = orgAddon.addons?.settings_schema
  const properties = rawSchema && 'properties' in rawSchema ? rawSchema.properties : null

  const initialValues: Record<string, unknown> = {}
  if (properties) {
    for (const [key, def] of Object.entries(properties)) {
      const existing = orgAddon.addon_settings?.find(s => s.key === key)
      initialValues[key] = existing?.value ?? def.default ?? ''
    }
  }

  const [values, setValues] = useState<Record<string, unknown>>(initialValues)

  if (!properties || Object.keys(properties).length === 0) {
    return (
      <div className="p-6">
        <p className="font-body text-[13px] text-[var(--text-secondary)] m-0 text-center">
          This add-on has no configurable settings.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-2 border border-[var(--lito-border)] rounded-md bg-transparent text-[var(--text-secondary)] font-body text-[13px] cursor-pointer"
        >
          Close
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      {error && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.2)] rounded-md text-[#ef4444] font-body text-xs">
          <AlertCircle size={14} />
          {error}
        </div>
      )}
      {/* Non-blocking, visually distinct from the error banner above (amber,
          not red) — the save already succeeded; this is just a heads-up. */}
      {warnings.length > 0 && (
        <div className="flex flex-col gap-1.5 px-3.5 py-2.5 bg-[rgba(217,119,6,0.1)] border border-[rgba(217,119,6,0.25)] rounded-md text-[#d97706] font-body text-xs">
          {warnings.map((w) => (
            <div key={w} className="flex items-start gap-2">
              <AlertTriangle size={14} className="shrink-0 mt-[1px]" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 px-3.5 py-2.5 bg-[rgba(34,197,94,0.1)] border border-[rgba(34,197,94,0.2)] rounded-md text-[#22c55e] font-body text-xs">
          <Check size={14} />
          Settings saved.
        </div>
      )}

      {Object.entries(properties)
        // Conditional visibility (2026-09-16, book_cta addon): a field with
        // `showIf` only renders while the CURRENT value of `showIf.key`
        // (live form state, not the initial value) is one of `showIf.equals`.
        // Fields with no `showIf` are unaffected — always shown, same as before.
        .filter(([, def]) => {
          if (!def.showIf) return true
          return def.showIf.equals.includes(values[def.showIf.key])
        })
        .map(([key, def]) => (
        <div key={key} className="flex flex-col gap-1.5">
          <label className="font-body text-xs font-medium text-[var(--text-primary)]">
            {def.title ?? key}
          </label>
          {def.description && (
            <p className="font-body text-[11px] text-[var(--text-secondary)] m-0">
              {def.description}
            </p>
          )}
          {def.type === 'boolean' ? (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(values[key])}
                onChange={e => setValues(prev => ({ ...prev, [key]: e.target.checked }))}
              />
              <span className="font-body text-xs text-[var(--text-secondary)]">
                {values[key] ? 'Enabled' : 'Disabled'}
              </span>
            </label>
          ) : def.enum ? (
            <Select
              className="w-full"
              value={String(values[key] ?? '')}
              onChange={(v) => setValues(prev => ({ ...prev, [key]: v }))}
              options={def.enum.map((opt) => ({ value: String(opt), label: String(opt) }))}
            />
          ) : def.type === 'string' && def.format === 'textarea' ? (
            <textarea
              rows={4}
              value={String(values[key] ?? '')}
              placeholder={def.placeholder}
              onChange={e => setValues(prev => ({ ...prev, [key]: e.target.value }))}
              className="px-3 py-2 rounded-md border border-[var(--lito-border)] bg-[var(--cms-input-bg,rgba(255,255,255,0.04))] text-[var(--text-primary)] font-body text-[13px] outline-none w-full box-border resize-y"
            />
          ) : (
            <input
              type={def.type === 'number' || def.type === 'integer' ? 'number' : 'text'}
              value={String(values[key] ?? '')}
              placeholder={def.placeholder}
              onChange={e => setValues(prev => ({
                ...prev,
                [key]: (def.type === 'number' || def.type === 'integer') ? Number(e.target.value) : e.target.value,
              }))}
              className="px-3 py-2 rounded-md border border-[var(--lito-border)] bg-[var(--cms-input-bg,rgba(255,255,255,0.04))] text-[var(--text-primary)] font-body text-[13px] outline-none w-full box-border"
            />
          )}
        </div>
      ))}

      <div className="flex gap-2 mt-1">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 py-2 border border-[var(--lito-border)] rounded-md bg-transparent text-[var(--text-secondary)] font-body text-[13px] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => onSave(values)}
          className={`flex-[2] py-2 border-none rounded-md bg-[#D4A853] text-[#1a1a1a] font-body text-[13px] font-semibold flex items-center justify-center gap-1.5 ${isSaving ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
        >
          {isSaving && <Loader2 size={13} className="animate-spin" />}
          Save Settings
        </button>
      </div>
    </div>
  )
}

// ─── Main View ────────────────────────────────────────────────────────────────

export function AddonsPageView({
  mergedAddons,
  isLoading,
  selectedOrgAddon,
  onSelectAddon,
  onInstall,
  onToggle,
  onSaveSettings,
  isInstalling,
  isToggling,
  isSavingSettings,
  settingsError,
  settingsSuccess,
  settingsWarnings,
  conflictBadgeBySlug, priceBySlug,
}: AddonsPageViewProps) {
  const [activeCategory, setActiveCategory] = useState<string>('all')

  const categories = ['all', ...Array.from(new Set(mergedAddons.map(m => m.addon.category)))]
  const filtered = activeCategory === 'all'
    ? mergedAddons
    : mergedAddons.filter(m => m.addon.category === activeCategory)
  const installedCount = mergedAddons.filter(m => !!m.orgAddon).length

  return (
    <div className="flex h-full min-h-0">
      {/* Main content */}
      <div className="flex-1 min-w-0 overflow-y-auto px-10 py-8">
        <div className="mb-7">
          <h1 className="font-[var(--font-heading)] text-[22px] font-semibold text-[var(--text-primary)] m-0">
            Add-Ons
          </h1>
          <p className="font-body text-[13px] text-[var(--text-secondary)] mt-1.5 mb-0">
            {installedCount} of {mergedAddons.length} add-ons installed
          </p>
        </div>

        {/* Plans-Addons project (2026-07-15): install/toggle on a
            plan-gated marketplace addon now returns a clear 403 from the
            backend (assertAddonAllowedForOrg) — this used to only surface
            inside the settings drawer, which stays closed during an
            install attempt, so the error was effectively invisible. Shown
            here at the page level regardless of drawer state. */}
        {settingsError && (
          <div className="flex items-center gap-2 px-3.5 py-2.5 mb-5 bg-[rgba(239,68,68,0.1)] border border-[rgba(239,68,68,0.2)] rounded-md text-[#ef4444] font-body text-xs">
            <AlertCircle size={14} />
            {settingsError}
          </div>
        )}

        <div className="flex gap-1.5 flex-wrap mb-6">
          {categories.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-[5px] rounded-full border font-body text-xs font-medium cursor-pointer capitalize transition-all duration-150 ${
                activeCategory === cat
                  ? 'border-[#D4A853] bg-[rgba(212,168,83,0.12)] text-[#D4A853]'
                  : 'border-[var(--lito-border)] bg-transparent text-[var(--text-secondary)]'
              }`}
            >
              {CATEGORY_LABELS[cat] ?? cat}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-[var(--text-secondary)] font-body text-[13px] gap-2.5">
            <Loader2 size={16} className="animate-spin opacity-60" />
            Loading add-ons…
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-[60px] text-center text-[var(--text-secondary)] font-body text-[13px]">
            No add-ons in this category.
          </div>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
            {filtered.map(({ addon, orgAddon }) => (
              <AddonCard
                key={addon.id}
                item={{ addon, orgAddon }}
                onInstall={() => onInstall(addon.slug)}
                onToggle={() => orgAddon && onToggle(orgAddon.id, !orgAddon.enabled)}
                onConfigure={() => orgAddon && onSelectAddon(orgAddon)}
                isInstalling={isInstalling}
                isToggling={isToggling}
                conflictBadge={conflictBadgeBySlug.get(addon.slug)}
                price={priceBySlug.get(addon.slug)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Settings drawer */}
      {selectedOrgAddon && (
        <div className="w-80 shrink-0 border-l border-[var(--lito-border)] bg-[var(--cms-card-bg)] overflow-y-auto">
          <div className="px-6 py-4 border-b border-[var(--lito-border)] flex items-center justify-between">
            <div>
              <div className="font-[var(--font-heading)] text-sm font-semibold text-[var(--text-primary)]">
                {selectedOrgAddon.addons?.name}
              </div>
              <div className="font-body text-[11px] text-[var(--text-secondary)] mt-0.5">
                Settings
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectAddon(null)}
              className="bg-transparent border-none cursor-pointer text-[var(--text-secondary)] p-1 font-body text-lg leading-none"
            >
              ×
            </button>
          </div>

          <SettingsPanel
            orgAddon={selectedOrgAddon}
            onClose={() => onSelectAddon(null)}
            onSave={(settings) => onSaveSettings(selectedOrgAddon.id, settings)}
            isSaving={isSavingSettings}
            error={settingsError}
            success={settingsSuccess}
            warnings={settingsWarnings}
          />
        </div>
      )}
    </div>
  )
}
