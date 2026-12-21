import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { customerUrl, sumMilestones, label, money } from '../format'

const { show, http } = vi.hoisted(() => ({ show: vi.fn(), http: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }))
vi.mock('@litostudio/ui-cms', () => ({
  http,
  useToast: () => ({ show }),
  getErrorMessage: (e: unknown) => (e instanceof Error ? e.message : 'error'),
  Modal: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? <div role="dialog">{children}</div> : null),
}))

import { freelanceflowService } from '@/services/freelanceflow.service'
import { QuotationForm } from '../QuotationForm'

describe('format helpers', () => {
  it('sums milestones in whole cents', () => { expect(sumMilestones([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3) })
  it('ignores blank amounts', () => { expect(sumMilestones([{ amount: Number('') }, { amount: 5 }])).toBe(5) })
  it('builds the customer link on the shop domain, never the CMS host', () => {
    expect(customerUrl('shop.example.com', '/freelanceflow/projects/1?token=t')).toBe('https://shop.example.com/freelanceflow/projects/1?token=t')
    expect(customerUrl(null, '/x')).toBeNull()
    expect(customerUrl('', '/x')).toBeNull()
  })
  it('labels snake_case statuses', () => { expect(label('pending_payment')).toBe('Pending Payment') })
  it('formats rupiah without decimals', () => { expect(money(2000000)).toContain('2.000.000') })
})

describe('freelanceflowService', () => {
  beforeEach(() => vi.clearAllMocks())
  it('lists quotations for a site', async () => {
    http.get.mockResolvedValue({ data: [{ id: 'q1' }] })
    expect(await freelanceflowService.listQuotations({ site_id: 's1' })).toEqual([{ id: 'q1' }])
    expect(http.get).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/quotations?site_id=s1')
  })
  it('omits empty filters from the query string', async () => {
    http.get.mockResolvedValue({ data: [] })
    await freelanceflowService.listProjects({})
    expect(http.get).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/projects')
  })
  it('sends a quotation without any client-computed total', async () => {
    http.post.mockResolvedValue({ data: { id: 'q1' } })
    await freelanceflowService.createQuotation({ site_id: 's', customer_name: 'A', customer_email: 'a@b.co', title: 'T', milestones: [{ label: 'x', amount: 5 }] })
    expect(http.post.mock.calls[0]![1]).not.toHaveProperty('total_amount')
  })
})

describe('freelanceflowService deliverables', () => {
  beforeEach(() => vi.clearAllMocks())
  it('submits a deliverable version to the project', async () => {
    http.post.mockResolvedValue({ data: { id: 'd1', version: 2 } })
    const out = await freelanceflowService.submitDeliverable('p1', { key: 'Logo', file_url: 'https://f.test/a.png', preview: true })
    expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/projects/p1/deliverables', { key: 'Logo', file_url: 'https://f.test/a.png', preview: true })
    expect(out.version).toBe(2)
  })
})

describe('QuotationForm', () => {
  const setup = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
    const onClose = vi.fn()
    render(<QueryClientProvider client={qc}><QuotationForm siteId="site-1" open onClose={onClose} /></QueryClientProvider>)
    return { onClose }
  }
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Customer name'), { target: { value: 'Zed' } })
    fireEvent.change(screen.getByLabelText('Customer email'), { target: { value: 'zed@example.com' } })
    fireEvent.change(screen.getByLabelText('Project title'), { target: { value: 'Logo' } })
    fireEvent.change(screen.getByLabelText('Milestone 1 name'), { target: { value: 'Deposit' } })
    fireEvent.change(screen.getByLabelText('Milestone 1 amount'), { target: { value: '500' } })
  }
  beforeEach(() => vi.clearAllMocks())

  it('keeps Create disabled until the form is valid', () => {
    setup()
    const btn = screen.getByRole('button', { name: 'Create draft' })
    expect(btn).toBeDisabled()
    fill()
    expect(btn).toBeEnabled()
  })

  it('rejects a bad email and a zero amount', () => {
    setup(); fill()
    fireEvent.change(screen.getByLabelText('Customer email'), { target: { value: 'nope' } })
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Customer email'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('Milestone 1 amount'), { target: { value: '0' } })
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeDisabled()
  })

  it('adds and removes milestones and shows the running total', () => {
    setup(); fill()
    fireEvent.click(screen.getByRole('button', { name: '+ Add milestone' }))
    fireEvent.change(screen.getByLabelText('Milestone 2 name'), { target: { value: 'Final' } })
    fireEvent.change(screen.getByLabelText('Milestone 2 amount'), { target: { value: '1500' } })
    expect(screen.getByText(/2[.,]000$/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove milestone 2' }))
    expect(screen.queryByLabelText('Milestone 2 name')).toBeNull()
  })

  it('submits to the API with the site and milestones, then closes', async () => {
    http.post.mockResolvedValue({ data: { id: 'q1' } })
    const { onClose } = setup(); fill()
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(http.post).toHaveBeenCalledWith('/api/v1/cms/freelanceflow/quotations', expect.objectContaining({
      site_id: 'site-1', customer_email: 'zed@example.com', milestones: [{ label: 'Deposit', amount: 500 }],
    }))
  })

  it('shows the server error and stays open when the API fails', async () => {
    http.post.mockRejectedValue(new Error('Access denied to this site'))
    const { onClose } = setup(); fill()
    fireEvent.click(screen.getByRole('button', { name: 'Create draft' }))
    await waitFor(() => expect(show).toHaveBeenCalledWith(expect.objectContaining({ message: 'Access denied to this site', variant: 'error' })))
    expect(onClose).not.toHaveBeenCalled()
  })
})
