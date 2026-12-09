/**
 * Brand palettes for the onboarding "Tell us about your business" step.
 *
 * Colors map onto the keys the website actually honors
 * (extra_settings.theme_colors → apps/website/composables/useThemeColors.ts):
 *
 *   key           lito              beauty             fashion
 *   accent        --lito-gold       --bx-accent        --nx-accent
 *   accent_hover  (not used)        --bx-accent-hover  --nx-accent-muted
 *   accent_text   --lito-gold-deep  --bx-accent-text   (not used)
 *   bg            --lito-cream      --bx-bg            --nx-bg
 *   text          --lito-ink        --bx-text          --nx-text
 *
 * So the roles offered in the UI depend on the selected template.
 */

export type BrandTone = 'professional' | 'warm' | 'bold' | 'minimal' | 'playful' | 'custom'
export type ColorKey = 'accent' | 'accent_hover' | 'accent_text' | 'bg' | 'text'
export type BrandColors = Record<ColorKey, string>
export type TemplateId = 'lito' | 'beauty' | 'fashion'

export interface ColorRole { key: ColorKey; label: string; hint: string }

const ROLES: Record<TemplateId, ColorRole[]> = {
  lito: [
    { key: 'accent',      label: 'Primary',    hint: 'Buttons, links, highlights' },
    { key: 'accent_text', label: 'Secondary',  hint: 'Deep accent for text on light backgrounds' },
    { key: 'bg',          label: 'Background', hint: 'Page background' },
    { key: 'text',        label: 'Text',       hint: 'Headings and body copy' },
  ],
  beauty: [
    { key: 'accent',       label: 'Primary',    hint: 'Buttons, links, highlights' },
    { key: 'accent_hover', label: 'Secondary',  hint: 'Hover and pressed state' },
    { key: 'accent_text',  label: 'Tertiary',   hint: 'Accent used as text on light backgrounds' },
    { key: 'bg',           label: 'Background', hint: 'Page background' },
    { key: 'text',         label: 'Text',       hint: 'Headings and body copy' },
  ],
  fashion: [
    { key: 'accent',       label: 'Primary',    hint: 'Buttons, links, highlights' },
    { key: 'accent_hover', label: 'Secondary',  hint: 'Muted accent / hover state' },
    { key: 'bg',           label: 'Background', hint: 'Page background' },
    { key: 'text',         label: 'Text',       hint: 'Headings and body copy' },
  ],
}

/** "blank" has no template of its own; it renders with Lito. */
export function resolveTemplate(slug: string): TemplateId {
  return slug === 'beauty' || slug === 'fashion' ? slug : 'lito'
}

export function colorRoles(template: string): ColorRole[] {
  return ROLES[resolveTemplate(template)]
}

/** Stock colors of each template — what the site looks like with no override. */
export const TEMPLATE_DEFAULTS: Record<TemplateId, BrandColors> = {
  lito:    { accent: '#d4a853', accent_hover: '#b68a3a', accent_text: '#b68a3a', bg: '#f7f4ee', text: '#111111' },
  beauty:  { accent: '#c4956a', accent_hover: '#a87a52', accent_text: '#8b5e3c', bg: '#faf8f5', text: '#2c2420' },
  fashion: { accent: '#0a0a0a', accent_hover: '#525252', accent_text: '#0a0a0a', bg: '#fafaf9', text: '#0a0a0a' },
}

/** Palette for each preset tone ('custom' has none — it is whatever the user picked). */
export const TONE_PALETTES: Record<Exclude<BrandTone, 'custom'>, BrandColors> = {
  professional: { accent: '#1f4e5f', accent_hover: '#163b49', accent_text: '#0f2f3a', bg: '#f7f9fa', text: '#14232b' },
  warm:         { accent: '#c4956a', accent_hover: '#a87a52', accent_text: '#8b5e3c', bg: '#faf5ef', text: '#2c2420' },
  bold:         { accent: '#e4572e', accent_hover: '#c2431d', accent_text: '#a63514', bg: '#fffaf5', text: '#111111' },
  minimal:      { accent: '#111111', accent_hover: '#3a3a3a', accent_text: '#111111', bg: '#fafaf9', text: '#0a0a0a' },
  playful:      { accent: '#7c4dff', accent_hover: '#5f35d6', accent_text: '#4a26b0', bg: '#fff8fd', text: '#1d1330' },
}

const HEX = /^#[0-9a-f]{6}$/i

export function isHex(v: string): boolean { return HEX.test(v) }

/** The preset tone whose palette equals `colors` on this template's roles, else 'custom'. */
export function toneForColors(colors: BrandColors, template: string): BrandTone {
  const keys = colorRoles(template).map((r) => r.key)
  for (const [tone, palette] of Object.entries(TONE_PALETTES) as [Exclude<BrandTone, 'custom'>, BrandColors][]) {
    if (keys.every((k) => colors[k].toLowerCase() === palette[k].toLowerCase())) return tone
  }
  return 'custom'
}

/** Only the keys this template uses, lowercased — the payload sent to the API. */
export function pickTemplateColors(colors: BrandColors, template: string): Partial<BrandColors> {
  return Object.fromEntries(colorRoles(template).map((r) => [r.key, colors[r.key].toLowerCase()]))
}
