/* eslint-disable @typescript-eslint/no-explicit-any -- store stand-ins, typed loosely on purpose */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { create } from 'zustand'
import type { ReactNode } from 'react'

// Node 25+ exposes a global `localStorage` that is undefined without --localstorage-file; stub a real one.
const mem = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
})

const USER = { id: 'u1', org_id: 'orgA' }
const orgA = { id: 'orgA', name: 'A' }
const orgB = { id: 'orgB', name: 'B' }
const siteB = { id: 's-b', organization_id: 'orgB', status: 'active' }

const useOrgStore = create<{ org: any; setOrg: (o: any) => void; clearOrg: () => void }>((set) => ({
  org: null, setOrg: (org) => set({ org }), clearOrg: () => set({ org: null }),
}))
const useWebsiteStore = create<{ activeSite: any; sites: any[]; setActiveSite: (s: any) => void; clearSites: () => void }>((set) => ({
  activeSite: null, sites: [], setActiveSite: (activeSite) => set({ activeSite }), clearSites: () => set({ activeSite: null, sites: [] }),
}))

const getSitesByOrg = vi.fn()
vi.mock('@litostudio/ui-cms', () => ({
  useOrgStore: () => useOrgStore(),
  useWebsiteStore: () => useWebsiteStore(),
  orgService: {
    getOrg: vi.fn(async () => orgA),
    getOrgs: vi.fn(async () => ({ data: [orgA, { ...orgB, org_role: 'owner' }] })),
    getSitesByOrg: (...a: unknown[]) => getSitesByOrg(...a),
  },
}))
const setUser = vi.fn()
vi.mock('@/stores/auth.store', () => ({ useAuthStore: () => ({ user: USER, setUser }) }))

import { useWorkspaceHydration } from '../useWorkspaceHydration'

const wrapper = ({ children }: { children: ReactNode }) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

describe('useWorkspaceHydration', () => {
  beforeEach(() => {
    localStorage.setItem('cms-workspace-owner', 'u1')
    useOrgStore.setState({ org: orgA })
    useWebsiteStore.setState({ activeSite: null, sites: [] })
    getSitesByOrg.mockReset()
  })

  it('does not stay stuck "hydrating" when the org changes while a site fetch is in flight', async () => {
    let release!: (v: unknown) => void
    getSitesByOrg.mockImplementationOnce(() => new Promise((r) => { release = r }))
    getSitesByOrg.mockResolvedValue({ data: [siteB] })

    const { result } = renderHook(() => useWorkspaceHydration(), { wrapper })
    await waitFor(() => expect(result.current.isHydrating).toBe(true))

    // org switched mid-flight (this used to cancel the run before it could reset the flag)
    act(() => useOrgStore.setState({ org: orgB }))
    await waitFor(() => expect(useWebsiteStore.getState().activeSite?.id).toBe('s-b'))
    await waitFor(() => expect(result.current.isHydrating).toBe(false))
    act(() => release({ data: [] })) // the stale first request resolving later must change nothing
    expect(useWebsiteStore.getState().activeSite?.id).toBe('s-b')
  })

  it('takes the role and org id of the workspace that is selected', async () => {
    getSitesByOrg.mockResolvedValue({ data: [siteB] })
    useOrgStore.setState({ org: orgB })
    renderHook(() => useWorkspaceHydration(), { wrapper })
    await waitFor(() => expect(setUser).toHaveBeenCalledWith({ ...USER, org_id: 'orgB', org_role: 'owner' }))
  })

  it('clears the flag when the sites request fails', async () => {
    getSitesByOrg.mockRejectedValue(new Error('boom'))
    const { result } = renderHook(() => useWorkspaceHydration(), { wrapper })
    await waitFor(() => expect(result.current.isHydrating).toBe(false))
    expect(useWebsiteStore.getState().activeSite).toBeNull()
  })
})
