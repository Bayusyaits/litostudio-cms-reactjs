// Period picker shared by the dashboard (presets only) and the Accounting page (presets or a custom range).
import { Select } from '@litostudio/ui-cms'
import { PERIOD_OPTIONS, isPeriod, type RangeSel } from './accounting.format'

const CUSTOM = { value: 'custom', label: 'Custom range' }

export function PeriodSelect({ value, onChange, allowCustom = false, from, to }: {
  value: RangeSel
  onChange: (r: RangeSel) => void
  allowCustom?: boolean
  /** The dates a preset covers, so picking "Custom range" starts from them. */
  from?: string
  to?: string
}) {
  const pick = (v: string) => {
    if (isPeriod(v)) onChange({ period: v })
    else if (v === 'custom') onChange({ period: 'custom', from: from ?? '', to: to ?? '' })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="w-44">
        <Select aria-label="Period" value={value.period} onChange={pick} options={allowCustom ? [...PERIOD_OPTIONS, CUSTOM] : PERIOD_OPTIONS} />
      </div>
      {value.period === 'custom' && (
        <>
          <input className="cms-input" style={{ width: 'auto' }} type="date" aria-label="From date" value={value.from} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          <input className="cms-input" style={{ width: 'auto' }} type="date" aria-label="To date" value={value.to} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </>
      )}
    </div>
  )
}
