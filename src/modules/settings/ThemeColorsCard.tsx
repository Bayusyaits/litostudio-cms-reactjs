// Website colour overrides (extra_settings.theme_colors), read by the website's useThemeColors().
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { themeService, saveSiteExtra, getErrorMessage } from '@litostudio/ui-cms'
import { HexRow } from '@/modules/onboarding/BrandColorPicker'

type Mode = 'light' | 'dark'
type Colors = Record<string, string | undefined> & { dark?: Record<string, string> }

const FIELDS: [string, string][] = [
  ['accent',       'Accent (buttons, links, highlights)'],
  ['accent_hover', 'Accent hover'],
  ['accent_text',  'Accent text on light backgrounds'],
  ['bg',           'Page background'],
  ['text',         'Text'],
]

export function ThemeColorsCard({ siteId, canEdit }: { siteId: string; canEdit: boolean }) {
  const qc = useQueryClient()
  const theme = useQuery({ queryKey: ['site-theme', siteId], queryFn: () => themeService.getSiteTheme(siteId) })
  const [mode, setMode] = useState<Mode>('light')
  const [draft, setDraft] = useState<Colors | null>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const colors = draft ?? ((theme.data?.extra_settings?.['theme_colors'] ?? {}) as Colors)
  const set = (key: string, value: string) =>
    setDraft(mode === 'light' ? { ...colors, [key]: value } as Colors : { ...colors, dark: { ...colors.dark, [key]: value } } as Colors)

  async function save() {
    setSaving(true); setMsg(null)
    try {
      await saveSiteExtra(siteId, [{ path: ['theme_colors'], value: draft }])
      await qc.invalidateQueries({ queryKey: ['site-theme', siteId] })
      setDraft(null)
      setMsg({ ok: true, text: 'Colors saved' })
    } catch (err) {
      setMsg({ ok: false, text: getErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="cms-card mb-5 p-6" aria-labelledby="theme-colors">
      <h2 id="theme-colors" className="font-body text-sm font-medium text-[var(--text-muted)] m-0">Theme colors</h2>
      <p className="font-body text-[11px] text-[var(--text-muted)] mt-1 mb-4">
        Hex values such as #C4956A. Blank uses the template color; in dark mode, blank uses the light value.
      </p>
      {theme.isError ? (
        <p role="alert" className="font-body text-xs text-[var(--cms-danger)]">Could not load the colors.</p>
      ) : theme.isLoading ? (
        <p className="font-body text-xs text-[var(--text-muted)]">Loading…</p>
      ) : (
        <fieldset disabled={!canEdit} className={`border-0 p-0 m-0 ${canEdit ? '' : 'opacity-60'}`}>
          <div className="flex gap-2 mb-4">
            {(['light', 'dark'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`cms-btn capitalize ${mode === m ? 'cms-btn-primary' : ''}`}>{m} mode</button>
            ))}
          </div>
          {FIELDS.map(([key, label]) => {
            const value = (mode === 'light' ? colors[key] : colors.dark?.[key]) ?? ''
            return (
              <div key={`${mode}-${key}`} className="flex items-center gap-3 mb-3">
                <HexRow label={label} value={value} allowBlank onChange={(hex) => set(key, hex)} />
                <span className="font-body text-xs text-[var(--text-muted)]">{label}</span>
              </div>
            )
          })}
          <button type="button" className="cms-btn cms-btn-primary" disabled={!draft || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save colors'}</button>
        </fieldset>
      )}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className="font-body text-xs text-[var(--text-muted)] mt-2">{msg.text}</p>}
    </section>
  )
}
