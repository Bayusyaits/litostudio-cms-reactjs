import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { show, http } = vi.hoisted(() => ({ show: vi.fn(), http: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))
vi.mock('@/lib/utils', () => ({ formatRelative: () => 'just now' }))
vi.mock('@litostudio/ui-cms', () => {
  const Btn = ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  return {
    http, Button: Btn,
    Select: ({ id, value, onChange, options }: { id?: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) => (
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    ), mediaService: { upload: vi.fn() },
    useToast: () => ({ show }), useWebsiteStore: () => ({ activeSite: { id: 's1' } }),
    getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : 'error'),
    StatusBadge: ({ status }: { status: string }) => <span>{status}</span>,
    SearchInput: ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => <input aria-label="search" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />,
    Modal: ({ open, children, title }: { open: boolean; children: React.ReactNode; title: string }) => (open ? <div role="dialog" aria-label={title}>{children}</div> : null),
    Drawer: ({ open, children, title, footer }: { open: boolean; children: React.ReactNode; title: string; footer?: React.ReactNode }) => (open ? <div role="dialog" aria-label={title}>{children}{footer}</div> : null),
    TicketThread: ({ messages, canReply, allowInternal }: { messages: { id: string; body: string }[]; canReply: boolean; allowInternal: boolean }) => (
      <div>{messages.map((m) => <p key={m.id}>{m.body}</p>)}{canReply && <span>composer</span>}{allowInternal && <span>internal-switch</span>}</div>
    ),
    DataTable: ({ data, columns, emptyTitle }: { data: Record<string, unknown>[]; columns: { key: string; render?: (r: never) => React.ReactNode }[]; emptyTitle: string }) => (
      data.length === 0 ? <p>{emptyTitle}</p> : <table><tbody>{data.map((r, i) => <tr key={i}>{columns.map((c) => <td key={c.key}>{c.render ? c.render(r as never) : null}</td>)}</tr>)}</tbody></table>
    ),
  }
})

import SupportPage from '../SupportPage'

const ticket = (o: Record<string, unknown> = {}) => ({ id: 't1', number: 'TCK-202612-000001', channel: 'storefront', subject: 'Where is my parcel?', status: 'open', priority: 'medium',
  reporter_email: 'sari@example.com', reporter_name: 'Sari', category_slug: 'order_status', reference_type: null, reference_id: null,
  last_reply_at: null, last_reply_by: 'requester', created_at: '2026-12-22T01:00:00Z', updated_at: '2026-12-22T01:00:00Z', internal_notes: null, ...o })
const page = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SupportPage /></QueryClientProvider>)

describe('SupportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    http.get.mockImplementation(async (url: string) => {
      if (url.includes('/counts')) return { data: { opened: 3, closed: 7, open: 2, pending: 1, resolved: 0 } }
      if (url.includes('/categories')) return { data: [{ slug: 'billing', name: 'Billing', description: 'Invoices and plans' }] }
      if (url.includes('/tickets/t1')) return { data: { ticket: ticket(), messages: [{ id: 'm1', author_type: 'requester', author_name: 'Sari', body: 'Parcel late', attachments: [], created_at: '2026-12-22T01:00:00Z' }] } }
      if (url.includes('/tickets')) return { data: [ticket()], meta: { total: 1, limit: 20, offset: 0 } }
      return { data: null }
    })
  })

  it('shows shopper tickets with Opened/Closed counts and asks the API for opened ones first', async () => {
    page()
    expect(await screen.findByText('Where is my parcel?')).toBeTruthy()
    expect(await screen.findByText('Opened (3)')).toBeTruthy()
    expect(screen.getByText('Closed (7)')).toBeTruthy()
    expect(screen.getByText('Showing result 1-1 of 1 entries')).toBeTruthy()
    const url = http.get.mock.calls.map((c) => c[0] as string).find((u) => u.includes('/tickets?'))!
    expect(url).toContain('channel=storefront')
    expect(url).toContain('status=opened')
  })

  it('switches to Closed and to "My requests"', async () => {
    page()
    await screen.findByText('Where is my parcel?')
    fireEvent.click(screen.getByText('Closed (7)'))
    await waitFor(() => expect(http.get.mock.calls.some((c) => String(c[0]).includes('status=closed'))).toBe(true))
    fireEvent.click(screen.getByRole('tab', { name: /My requests/ }))
    await waitFor(() => expect(http.get.mock.calls.some((c) => String(c[0]).includes('channel=platform'))).toBe(true))
  })

  it('disables Previous on page one and Next when everything fits', async () => {
    page()
    await screen.findByText('Where is my parcel?')
    expect((screen.getByText('Previous') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByText('Next') as HTMLButtonElement).disabled).toBe(true)
  })

  it('opens a ticket with the staff controls: conversation, internal switch, status and notes', async () => {
    page()
    fireEvent.click(await screen.findByText('Open'))
    expect(await screen.findByText('Parcel late')).toBeTruthy()
    expect(screen.getByText('internal-switch')).toBeTruthy()
    expect(screen.getByText('composer')).toBeTruthy()
    expect(screen.getByLabelText(/Private notes/)).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Status' }), { target: { value: 'resolved' } })
    await waitFor(() => expect(http.patch).toHaveBeenCalledWith('/api/v1/cms/support/tickets/t1', { status: 'resolved' }))
  })

  it('new request: needs category, subject and details, then posts to the platform', async () => {
    http.post.mockResolvedValue({ data: ticket({ number: 'TCK-202612-000002', channel: 'platform' }) })
    page()
    fireEvent.click(screen.getByText('Contact Lito Studio'))
    const send = await screen.findByText('Send request')
    expect((send as HTMLButtonElement).disabled).toBe(true)
    await screen.findByText('Billing')
    fireEvent.change(screen.getByLabelText('What do you need help with?'), { target: { value: 'billing' } })
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Invoice is wrong' } })
    fireEvent.change(screen.getByLabelText('Details'), { target: { value: 'Charged twice this month' } })
    expect((send as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(send)
    await waitFor(() => expect(http.post).toHaveBeenCalledWith('/api/v1/cms/support/tickets', expect.objectContaining({ category: 'billing', subject: 'Invoice is wrong', priority: 'medium' })))
    await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' })))
  })
})
