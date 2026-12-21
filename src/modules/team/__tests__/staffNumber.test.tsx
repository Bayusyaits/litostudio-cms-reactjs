import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToastProvider } from '@litostudio/ui-cms'
import { TeamPageView } from '../TeamPageView'
import type { TeamMember } from '@/services/team.service'

const member = (over: Partial<TeamMember> = {}): TeamMember => ({
  id: 'm1', user_id: 'u1', org_id: 'o1', role: 'editor', email: 'rina@x.co', full_name: 'Rina', avatar_url: null,
  joined_at: '2026-12-01T00:00:00Z', status: 'active', staff_number: 'STF-007', ...over,
})
const view = (props: Partial<React.ComponentProps<typeof TeamPageView>> = {}) => render(
  <ToastProvider><MemoryRouter>
    <TeamPageView members={[member()]} isLoading={false} onInvite={() => {}} inviting={false} inviteError={null}
      onChangeRole={() => {}} onRemove={() => {}} currentUserIsOwner={false} canInvite {...props} />
  </MemoryRouter></ToastProvider>,
)
const table = () => within(screen.getByRole('table'))

describe('staff ID number on the team page', () => {
  it('is only text for people who cannot edit it', () => {
    view()
    expect(table().getByText('STF-007')).toBeTruthy()
    expect(table().queryByLabelText('Staff ID of Rina')).toBeNull()
  })

  it('saves when the box is left, only when it changed, and trims spaces', () => {
    const save = vi.fn()
    view({ canEditStaffNumber: true, onSaveStaffNumber: save })
    const box = table().getByLabelText('Staff ID of Rina') as HTMLInputElement
    expect(box.value).toBe('STF-007')
    fireEvent.blur(box)
    expect(save).not.toHaveBeenCalled()
    fireEvent.change(box, { target: { value: '  STF-100 ' } })
    fireEvent.blur(box)
    expect(save).toHaveBeenCalledWith('u1', 'STF-100')
    fireEvent.change(box, { target: { value: '' } })
    fireEvent.blur(box)
    expect(save).toHaveBeenLastCalledWith('u1', '')
  })
})
