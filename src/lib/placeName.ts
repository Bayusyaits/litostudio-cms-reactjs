const KEEP_UPPER = new Set(['DKI', 'DI'])

/** "PULAU NUSA TENGGARA" → "Nusa Tenggara", "KABUPATEN GIANYAR" → "Gianyar", "KOTA DENPASAR" → "Kota Denpasar". */
export function placeName(raw: string): string {
  return raw
    .replace(/^(PULAU|KABUPATEN)\s+/i, '')
    .split(/\s+/)
    .map((w) => {
      const upper = w.toUpperCase()
      if (KEEP_UPPER.has(upper)) return upper
      if (upper === 'DAN') return 'dan'
      return upper.charAt(0) + w.slice(1).toLowerCase()
    })
    .join(' ')
}
