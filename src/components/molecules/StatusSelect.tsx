// A status dropdown inside a table row: picking a value saves it at once. A failed save is reported by the caller.
import { Select } from '@litostudio/ui-cms'

export function StatusSelect({ value, label, onSave, activeLabel = 'Active', options = ['active', 'draft', 'archived'] }: {
  value: string
  label: string
  onSave: (next: string) => Promise<unknown>
  /** What "active" is called on this page (services say Published). */
  activeLabel?: string
  options?: readonly string[]
}) {
  const text = (v: string) => (v === 'active' ? activeLabel : v.charAt(0).toUpperCase() + v.slice(1))
  return (
    <Select
      className="w-28" aria-label={label} value={value}
      onChange={(v) => { if (v !== value) void onSave(v).catch(() => undefined) }}
      options={options.map((v) => ({ value: v, label: text(v) }))}
    />
  )
}
