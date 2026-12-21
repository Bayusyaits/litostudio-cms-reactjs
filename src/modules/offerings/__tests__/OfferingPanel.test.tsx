// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const get = vi.fn()
const put = vi.fn()
vi.mock('@litostudio/ui-cms', () => ({
  http: { get: (...a: unknown[]) => get(...a), put: (...a: unknown[]) => put(...a) },
  useToast: () => ({ show: vi.fn() }),
  getErrorMessage: () => 'error',
  Spinner: () => <span>loading</span>,
  Button: ({ skin: _skin, size: _size, variant: _variant, ...p }: Record<string, unknown>) => <button type="button" {...p} />,
  Select: ({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) => (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}))

import { OfferingPanel } from '../OfferingPanel'

const offering = (extra: object) => ({
  data: { is_service: true, booking_enabled: true, settings: null, relations: [], candidates: [{ id: 'kit', name: 'Care kit' }], ...extra },
})

function open() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OfferingPanel productId="s1" />
    </QueryClientProvider>,
  )
}

describe('OfferingPanel', () => {
  beforeEach(() => { cleanup(); get.mockReset(); put.mockReset().mockResolvedValue({}) })

  it('saves the schedule and the linked product', async () => {
    get.mockResolvedValue(offering({}))
    open()
    const [type] = await screen.findAllByRole('combobox')
    fireEvent.change(type!, { target: { value: 'slot' } })
    const link = screen.getAllByRole('combobox').at(-1)!
    fireEvent.change(link, { target: { value: 'kit' } })
    fireEvent.click(screen.getByText('Save booking and links'))

    await waitFor(() => expect(put).toHaveBeenCalled())
    const [url, body] = put.mock.calls[0]!
    expect(url).toBe('/api/v1/cms/content/offerings/s1')
    expect(body.settings).toMatchObject({ booking_type: 'slot', duration_minutes: 60, technicians: [] })
    expect(body.relations).toEqual([{ id: 'kit', required: false, discount_percent: 0 }])
  })

  it('sends only links when the booking add-on is off', async () => {
    get.mockResolvedValue(offering({ booking_enabled: false }))
    open()
    fireEvent.click(await screen.findByText('Save booking and links'))
    await waitFor(() => expect(put).toHaveBeenCalled())
    expect(put.mock.calls[0]![1]).toEqual({ relations: [] })
  })
  it('titles the product-side panel "Related Services" with a plain-language hint, as a card title', async () => {
    get.mockResolvedValue(offering({ is_service: false }))
    open()
    const title = await screen.findByRole('heading', { name: 'Related Services' })
    expect(title.tagName).toBe('H3')
    expect(title.className).toContain('font-body')
    expect(screen.getByText(/Installation, maintenance and other services sold with this product/)).toBeTruthy()
    expect(screen.getByText('Save links')).toBeTruthy()
  })

  it('titles the service-side panel "Related products"', async () => {
    get.mockResolvedValue(offering({}))
    open()
    expect(await screen.findByRole('heading', { name: 'Related products' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Booking' })).toBeTruthy()
  })
})
