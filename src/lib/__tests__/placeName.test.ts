import { describe, it, expect } from 'vitest'
import { placeName } from '../placeName'

describe('placeName', () => {
  it.each([
    ['PULAU BANGKA DAN BELITUNG', 'Bangka dan Belitung'],
    ['KABUPATEN GIANYAR', 'Gianyar'],
    ['KOTA DENPASAR', 'Kota Denpasar'],
    ['DI YOGYAKARTA', 'DI Yogyakarta'],
    ['DKI JAKARTA', 'DKI Jakarta'],
  ])('%s → %s', (raw, shown) => {
    expect(placeName(raw)).toBe(shown)
  })
})
