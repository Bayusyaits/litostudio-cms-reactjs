import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const auth = vi.hoisted(() => ({ role: 'owner' }))
vi.mock('@/stores/auth.store', () => ({ useAuthStore: (pick: (s: object) => unknown) => pick({ user: { org_role: auth.role } }) }))
import SettingsTabs from '../SettingsTabs'

const open = (path: string) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes><Route element={<SettingsTabs />}>
      <Route path="/settings/design" element={<p>design</p>} />
      <Route path="/settings/security" element={<p>security</p>} />
    </Route></Routes>
  </MemoryRouter>,
)
beforeEach(() => { cleanup(); auth.role = 'owner' })

describe('Settings tabs', () => {
  it('gives owners every section', () => {
    open('/settings/design')
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['Design', 'Languages', 'Security', 'Activity'])
  })
  it('keeps Activity for the owner', () => {
    auth.role = 'admin'
    open('/settings/design')
    expect(screen.queryByText('Activity')).toBeNull()
  })
  it('sends editors to Security, their only section', () => {
    auth.role = 'editor'
    open('/settings/design')
    expect(screen.getByText('security')).toBeTruthy()
    expect(screen.queryByText('design')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})
