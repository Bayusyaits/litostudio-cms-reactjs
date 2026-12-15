/**
 * BrandColorPicker — one row per color role: native color wheel + hex input.
 * Styling follows the shared form-field tokens (see ui-cms fieldStyles).
 */
import { useState, useEffect } from 'react'
import { colorRoles, isHex, type BrandColors, type ColorKey } from './brandPalettes'

export function HexRow({
  label, value, disabled, allowBlank, onChange,
}: { label: string; value: string; disabled?: boolean; allowBlank?: boolean; onChange: (hex: string) => void }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const invalid = text !== '' && !isHex(text)

  return (
    <div className="flex items-center gap-3">
      <input
        type="color"
        aria-label={`${label} color`}
        value={isHex(value) ? value : '#000000'}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-10 h-10 rounded-lg border border-[var(--lito-border)] bg-[var(--cms-card-bg)] p-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      />
      <input
        type="text"
        aria-label={`${label} hex`}
        aria-invalid={invalid}
        value={text}
        disabled={disabled}
        maxLength={7}
        spellCheck={false}
        placeholder="#000000"
        onChange={(e) => {
          const v = e.target.value.trim()
          const next = v && !v.startsWith('#') ? `#${v}` : v
          setText(next)
          if (isHex(next) || (allowBlank && !next)) onChange(next.toLowerCase())
        }}
        onBlur={() => setText(isHex(text) ? text.toLowerCase() : value)}
        className={[
          'cms-input w-28 font-mono text-sm uppercase',
          invalid ? 'border-[var(--s-danger)]' : '',
          disabled ? 'opacity-60 cursor-not-allowed' : '',
        ].join(' ')}
      />
    </div>
  )
}

export function BrandColorPicker({
  template, colors, disabled, onChange,
}: {
  template: string
  colors: BrandColors
  disabled?: boolean
  onChange: (key: ColorKey, hex: string) => void
}) {
  return (
    <div className="space-y-3">
      {colorRoles(template).map((r) => (
        <HexRow
          key={r.key}
          label={r.label}
          value={colors[r.key]}
          disabled={disabled}
          onChange={(hex) => onChange(r.key, hex)}
        />
      ))}
    </div>
  )
}
