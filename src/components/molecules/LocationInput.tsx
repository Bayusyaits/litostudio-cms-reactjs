// Location text field with suggestions from the reference tables. Typing a place that isn't listed
// keeps it on this content only — nothing is added to any list.
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FIELD_LIMITS, FormField } from '@litostudio/ui-cms'
import { wilayahService } from '@/services/wilayah.service'
import { placeName } from '@/lib/placeName'
import { SuggestionList } from './TaxonomySuggestions'

export type LocationKind = 'island' | 'region' | 'province' | 'country' | 'place'

export function LocationInput({ kind, label, value, onChange, placeholder }: {
  kind: LocationKind; label: string; value: string; onChange: (v: string) => void; placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false)
  const needle = value.trim().toLowerCase()
  const [search, setSearch] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setSearch(value.trim()), 300)
    return () => clearTimeout(timer)
  }, [value])

  const provinces = useQuery({
    queryKey: ['wilayah-provinces'],
    queryFn: () => wilayahService.getProvinces(),
    enabled: open && (kind === 'island' || kind === 'province' || kind === 'place'),
    staleTime: Infinity,
  })
  // 7,000+ districts: search on the server instead of loading them all.
  const regions = useQuery({
    queryKey: ['wilayah-regions', search],
    queryFn: () => wilayahService.searchRegions(search),
    enabled: open && (kind === 'region' || kind === 'place') && search.length >= 2,
    staleTime: 5 * 60 * 1000,
  })

  const countries = useQuery({
    queryKey: ['wilayah-countries'],
    queryFn: () => wilayahService.getCountries(),
    enabled: open && kind === 'country',
    staleTime: 5 * 60 * 1000,
  })

  // Empty for the kinds whose query is not enabled. `place` offers provinces and regions together.
  const names =
    kind === 'country' ? (countries.data ?? [])
      : kind === 'island' ? (provinces.data ?? []).map((p) => p.island_name ?? '')
        : [...(provinces.data ?? []).map((p) => p.name), ...(regions.data ?? [])]
  const all = [...new Set(names.filter(Boolean).map(placeName))].sort()
  const matches = typed ? all.filter((n) => n.toLowerCase().includes(needle)) : all
  const close = () => { setOpen(false); setTyped(false) }

  return (
    <div className="relative">
      <FormField
        label={label}
        value={value}
        placeholder={placeholder}
        maxLength={FIELD_LIMITS.LOCATION}
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(e) => { onChange(e.target.value); setTyped(true); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); close() }
          else if (e.key === 'Escape') close()
          // Tab takes the suggestion when typing has narrowed the list to one.
          else if (e.key === 'Tab' && typed && needle && matches.length === 1) { onChange(matches[0]!); close() }
        }}
      />
      {open && <SuggestionList options={matches.map((name) => ({ name, general: false }))} onPick={(name) => { onChange(name); close() }} />}
    </div>
  )
}
