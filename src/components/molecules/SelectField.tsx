// A labelled Select laid out exactly like FormField, so the two line up side by side.
import { useId } from 'react'
import { Select, type SelectOption } from '@litostudio/ui-cms'

export function SelectField({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (value: string) => void
  options: SelectOption[]
}) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      {/* The flex row keeps the label's bottom margin from collapsing, as in FormField. */}
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="cms-label">{label}</label>
      </div>
      <Select id={id} value={value} onChange={onChange} options={options} />
    </div>
  )
}
