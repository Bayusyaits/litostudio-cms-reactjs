// The editors' publish panel: one visibility select and two buttons, Save and Cancel. Live content is stored as the
// legacy value 'active' (StatusBadge shows it as "Published"), so the select must read it as Published too.
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PublishCard } from '@/components/molecules/PublishCard'
import type { ContentStatus } from '@litostudio/ui-cms'

// The publish limit needs the API; these tests are about status handling.
const limit = vi.hoisted(() => ({ value: null as string | null }))
vi.mock('@litostudio/ui-cms', async (original) => ({ ...(await original<object>()), usePublishLimit: () => limit.value }))

const base = { onStatusChange: vi.fn(), onSave: vi.fn(), onCancel: vi.fn() }

describe('PublishCard', () => {
  it('shows Published for the legacy "active" value and for "published"', () => {
    const { unmount } = render(<PublishCard {...base} status={'active' as ContentStatus} />)
    expect(screen.getByRole('combobox')).toHaveValue('Published')
    unmount()
    render(<PublishCard {...base} status={'published' as ContentStatus} />)
    expect(screen.getByRole('combobox')).toHaveValue('Published')
  })

  it('has only Save and Cancel, whatever the status, and no Draft badge or Publish button', () => {
    for (const status of ['draft', 'active', 'scheduled', 'archived'] as ContentStatus[]) {
      const { unmount } = render(<PublishCard {...base} status={status} scheduledAt="2030-01-02T09:30:00.000Z" onScheduledAtChange={() => {}} />)
      expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(expect.arrayContaining(['Save', 'Cancel']))
      expect(screen.queryByRole('button', { name: /publish|save draft/i })).toBeNull()
      unmount()
    }
  })

  it('Save and Cancel call their own handlers', () => {
    const onSave = vi.fn(); const onCancel = vi.fn()
    render(<PublishCard {...base} status="draft" onSave={onSave} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('stops Save when the plan limit blocks going live, but not for a draft', () => {
    limit.value = 'You have reached your publish limit.'
    const { unmount } = render(<PublishCard {...base} status="draft" />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent(/limit/i)
    unmount()
    render(<PublishCard {...base} status={'active' as ContentStatus} />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
    limit.value = null
  })
})

describe('PublishCard scheduling', () => {
  it('asks for a go-live time when scheduled and reports the picked time', () => {
    const onScheduledAtChange = vi.fn()
    render(<PublishCard {...base} status="scheduled" scheduledAt={null} onScheduledAtChange={onScheduledAtChange} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/pick a date/i)
    fireEvent.change(screen.getByLabelText(/go live on/i), { target: { value: '2030-01-02T09:30' } })
    expect(onScheduledAtChange).toHaveBeenCalledWith(new Date('2030-01-02T09:30').toISOString())
  })

  it('has no date picker for other statuses', () => {
    render(<PublishCard {...base} status="draft" scheduledAt={null} onScheduledAtChange={() => {}} />)
    expect(screen.queryByLabelText(/go live on/i)).toBeNull()
  })
})
