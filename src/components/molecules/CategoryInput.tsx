// Category text field with suggestions. Typing (or picking) sets this content's category; "Save" also keeps it in
// the website's own category list for next time.
import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FIELD_LIMITS, useWebsiteStore } from '@litostudio/ui-cms'
import { categoryService } from '@/services/taxonomy.service'
import { SuggestionList, useTaxonomyOptions } from './TaxonomySuggestions'

export function CategoryInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false)
  const { options: saved, save } = useTaxonomyOptions('categories')
  const siteId = useWebsiteStore((s) => s.activeSite?.id)
  const recorded = useQuery({ queryKey: ['categories-recorded', siteId], queryFn: () => categoryService.recorded(siteId!), enabled: !!siteId }).data
  // Saved categories first, then names already used on this website's content.
  const options = [...saved, ...(recorded ?? []).filter((name) => !saved.some((o) => o.name.toLowerCase() === name.toLowerCase()))
    .map((name) => ({ name, general: false }))]

  const needle = value.trim().toLowerCase()
  const exists = options.some((o) => o.name.toLowerCase() === needle)
  const matches = typed ? options.filter((o) => o.name.toLowerCase().includes(needle)) : options
  const close = () => { setOpen(false); setTyped(false) }

  return (
    <div className="space-y-1.5">
      <label className="cms-label" htmlFor={id}>Category</label>
      <div className="relative">
        <input
          id={id}
          className="cms-input w-full"
          value={value}
          placeholder={placeholder}
          maxLength={FIELD_LIMITS.CONTENT_CATEGORY}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onChange={(e) => { onChange(e.target.value.replace(/,/g, '')); setTyped(true); setOpen(true) }}
          // A comma or Enter just accepts the text for this content.
          onKeyDown={(e) => {
              if (e.key === ',' || e.key === 'Enter') { e.preventDefault(); close() }
              else if (e.key === 'Escape') close()
              // Tab takes the suggestion when typing has narrowed the list to one.
              else if (e.key === 'Tab' && typed && needle && matches.length === 1) { onChange(matches[0]!.name); close() }
            }}
        />
        {open && (
          <SuggestionList options={matches} onPick={(name) => { onChange(name); close() }}
            newName={exists ? undefined : value.trim()} onSave={save && (() => { save(value.trim()); close() })} />
        )}
      </div>
    </div>
  )
}
