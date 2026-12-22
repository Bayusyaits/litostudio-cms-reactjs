import { describe, it, expect } from 'vitest'
import { formatDateTime, formatTime } from '../../../../packages/ui-cms/src/utils/dateTime'

describe('date format', () => {
  const iso = '2026-12-09T06:27:00Z'
  it('reads "Dec 9 2026, 1:27 PM" for a viewer in Indonesia, whatever the server zone', () => {
    expect(formatDateTime(iso, 'Asia/Jakarta')).toBe('Dec 9 2026, 1:27 PM')
  })
  it('follows the viewer: same moment, another place, another clock', () => {
    expect(formatDateTime(iso, 'Asia/Singapore')).toBe('Dec 9 2026, 2:27 PM')
    expect(formatDateTime(iso, 'America/New_York')).toBe('Dec 9 2026, 1:27 AM')
    expect(formatTime(iso, 'Asia/Jakarta')).toBe('1:27 PM')
  })
  it('rolls the day over when the viewer is already on the next day', () => {
    expect(formatDateTime('2026-12-09T20:00:00Z', 'Asia/Jakarta')).toBe('Dec 10 2026, 3:00 AM')
  })
  it('never shifts a bare calendar day and gives it no time', () => {
    expect(formatDateTime('2026-12-09', 'America/Los_Angeles')).toBe('Dec 9 2026')
    expect(formatDateTime('2026-12-09', 'Pacific/Kiritimati')).toBe('Dec 9 2026')
  })
  it('is empty for nothing or junk', () => {
    expect(formatDateTime(null)).toBe('')
    expect(formatDateTime('nope')).toBe('')
  })
})
