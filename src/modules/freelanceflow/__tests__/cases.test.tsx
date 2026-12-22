import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'

const { show, http } = vi.hoisted(() => ({ show: vi.fn(), http: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))
vi.mock('@litostudio/ui-cms', () => ({
  http,
  formatDateTime: (v: string | Date | null | undefined) => (v ? new Date(v).toISOString().slice(0, 10) : ''),
  useToast: () => ({ show }),
  getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : 'error'),
  Modal: ({ open, children, title }: { open: boolean; children: React.ReactNode; title?: string }) => (open ? <div role="dialog" aria-label={title}>{children}</div> : null),
  DataTable: ({ data, columns, emptyTitle }: { data: Record<string, unknown>[]; columns: { key: string; render?: (r: never) => React.ReactNode }[]; emptyTitle: string }) => (
    data.length === 0 ? <p>{emptyTitle}</p> : <table><tbody>{data.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r as never) : null}</td>)}</tr>)}</tbody></table>
  ),
}))

import { freelanceflowService } from '@/services/freelanceflow.service'
import { CasesTab } from '../CasesTab'

const c = (o: Record<string, unknown> = {}) => ({ id: 'c1', subject_id: 'p1', case_type: 'complaint', title: 'Wrong logo', description: 'Not what we agreed', status: 'open', amount_disputed: 300000, held_amount: 300000,
  response_due_at: '2030-01-01T00:00:00Z', outcome: null, refund_amount: null, decision_reason: null, created_at: '2026-01-01T00:00:00Z', ...o })
const renderTab = () => render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CasesTab siteId="s1" /></QueryClientProvider></MemoryRouter>)

describe('freelanceflowService cases', () => {
  beforeEach(() => vi.clearAllMocks())
  it('lists cases for a site', async () => {
    http.get.mockResolvedValue({ data: [c()] })
    await freelanceflowService.listCases({ site_id: 's1' })
    expect(http.get).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/cases?site_id=s1')
  })
  it('answers through respond or message', async () => {
    http.post.mockResolvedValue({ data: c() })
    await freelanceflowService.answerCase('c1', 'respond', { message: 'hi' })
    expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/cases/c1/respond', { message: 'hi' })
  })
})

describe('CasesTab', () => {
  beforeEach(() => vi.clearAllMocks())

  it('lists cases with what is on hold, and offers Answer only on an open case', async () => {
    http.get.mockResolvedValue({ data: [c(), c({ id: 'c2', status: 'resolved', held_amount: 0, title: 'Typo' })] })
    renderTab()
    expect(await screen.findByText('Wrong logo')).toBeTruthy()
    expect(screen.getByText(/300\.000/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Answer' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Open' })).toHaveLength(1)
  })

  it('shows an empty state', async () => {
    http.get.mockResolvedValue({ data: [] })
    renderTab()
    expect(await screen.findByText('No complaints or warranty claims')).toBeTruthy()
  })

  it('opens a case, shows the conversation, and sends an answer (respond while open)', async () => {
    http.get.mockImplementation(async (url: string) => url.includes('/cases/c1')
      ? { data: { case: c(), messages: [{ id: 'm1', type: 'case.opened', message: 'It is wrong', actor_type: 'customer', url: null, created_at: 't' }] } }
      : { data: [c()] })
    http.post.mockResolvedValue({ data: c({ status: 'responded' }) })
    renderTab()
    fireEvent.click(await screen.findByRole('button', { name: 'Answer' }))
    expect(await screen.findByText('It is wrong')).toBeTruthy()
    expect(screen.getByText(/held from your balance/)).toBeTruthy()
    const send = screen.getByRole('button', { name: 'Send answer' })
    expect((send as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'We will redo it' } })
    fireEvent.change(screen.getByLabelText('Link'), { target: { value: 'https://e/fix.png' } })
    fireEvent.click(send)
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/cases/c1/respond', { message: 'We will redo it', url: 'https://e/fix.png' }))
  })

  it('a closed case has no reply form', async () => {
    http.get.mockImplementation(async (url: string) => url.includes('/cases/c1')
      ? { data: { case: c({ status: 'resolved', decision_reason: 'Refunded part', refund_amount: 200000 }), messages: [] } } : { data: [c({ status: 'resolved' })] })
    renderTab()
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }))
    expect(await screen.findByText(/Refunded part/)).toBeTruthy()
    expect(screen.queryByLabelText('Your message')).toBeNull()
  })

  it('shows the server message when sending is refused', async () => {
    http.get.mockImplementation(async (url: string) => url.includes('/cases/c1') ? { data: { case: c({ status: 'in_review' }), messages: [] } } : { data: [c({ status: 'in_review' })] })
    http.post.mockRejectedValue(new Error('This case is already closed'))
    renderTab()
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }))
    fireEvent.change(await screen.findByLabelText('Your message'), { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(show).toHaveBeenCalledWith({ message: 'This case is already closed', variant: 'error' }))
    expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/cases/c1/message', { message: 'hello' })
  })
})
