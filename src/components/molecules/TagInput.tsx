/**
 * TagInput — comma or Enter-separated tag input.
 *
 * Suggests general and own tags. A comma or Enter adds the tag to this content only; the "Save" row in the dropdown
 * (owner/admin) also keeps it in the website's own tag list.
 *
 * Controlled: value = string[] tags, onChange called on add/remove.
 *
 * Limits (Shopify-aligned):
 *   maxTags        — max number of tags (default 20)
 *   maxTagLength   — max characters per tag (default 50)
 */

import { useRef, useState, KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { Tag } from '@litostudio/ui-cms'
import { SuggestionList, useTaxonomyOptions } from './TaxonomySuggestions'

interface TagInputProps {
  value: string[]
  onChange: (tags: string[]) => void
  placeholder?: string
  disabled?: boolean
  maxTags?: number
  /** Max characters per individual tag (default 50) */
  maxTagLength?: number
  className?: string
  /** Offer the website's tag list (content tags only — not variant colours/sizes). */
  suggestTags?: boolean
}

const normalize = (raw: string) => raw.trim().toLowerCase().replace(/\s+/g, '-')

export function TagInput({
  value = [],
  onChange,
  placeholder = 'Add tag…',
  disabled,
  maxTags = 20,
  maxTagLength = 50,
  className,
  suggestTags = false,
}: TagInputProps) {
  const [input, setInput] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  // Set when Tab already added a suggestion, so blur doesn't also add the half-typed text.
  const pickedByTab = useRef(false)
  const { options, save } = useTaxonomyOptions('tags', suggestTags)
  const needle = normalize(input)
  const matches = options.filter((o) => !value.includes(normalize(o.name)) && normalize(o.name).includes(needle))
  const exists = options.some((o) => normalize(o.name) === needle)

  const addTag = (raw: string) => {
    const tag = normalize(raw)
    if (!tag || value.includes(tag) || value.length >= maxTags) return
    // Enforce per-tag character limit (silently truncate to be non-disruptive)
    const safeTag = tag.slice(0, maxTagLength)
    onChange([...value, safeTag])
    setInput('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addTag(input)
    } else if (e.key === 'Tab' && needle && matches.length === 1) {
      // Tab takes the suggestion when typing has narrowed the list to one.
      pickedByTab.current = true
      addTag(matches[0]!.name)
    } else if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  const onBlur = () => {
    setOpen(false)
    if (input.trim() && !pickedByTab.current) addTag(input)
    pickedByTab.current = false
  }

  return (
    <div className="relative">
      <div
        className={cn(
          'flex flex-wrap gap-1.5 items-center w-full min-h-[38px]',
          'cms-input py-1.5 cursor-text',
          disabled && 'opacity-60 cursor-not-allowed',
          className,
        )}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag) => (
          <Tag
            key={tag}
            label={tag}
            onRemove={disabled ? undefined : () => onChange(value.filter((t) => t !== tag))}
          />
        ))}
        {value.length < maxTags && (
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            placeholder={value.length === 0 ? placeholder : ''}
            disabled={disabled}
            maxLength={maxTagLength}
            className="flex-1 min-w-[120px] bg-transparent border-0 !outline-none !shadow-none font-body text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
          />
        )}
      </div>
      {suggestTags && open && !disabled && (
        <SuggestionList options={matches} onPick={(name) => { addTag(name); setInput('') }}
          newName={exists ? undefined : input.trim()} onSave={save && (() => { save(input.trim()); addTag(input) })} />
      )}
    </div>
  )
}
