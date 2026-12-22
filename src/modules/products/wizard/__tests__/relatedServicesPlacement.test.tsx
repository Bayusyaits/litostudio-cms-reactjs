// @vitest-environment jsdom
// Related services are linked from the Information step only, not under every step.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const { getById } = vi.hoisted(() => ({ getById: vi.fn() }))

vi.mock('@litostudio/ui-cms', () => ({
  useWebsiteStore: () => ({ activeSite: { id: 's1' } }),
  draftMediaStore: { resolveUrl: vi.fn(), resolveUrls: vi.fn() },
  isPublishedStatus: () => false,
  useUnsavedChangesGuard: () => ({ dialog: null, markSaved: () => {}, isDirty: () => false }),
}))
vi.mock('@/components/organisms/ContentEditorLayout', () => ({ ContentEditorLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))
vi.mock('@/components/molecules/PublishCard', () => ({ PublishCard: () => null }))
vi.mock('@/components/molecules/VariantsCard', () => ({ VariantsCard: () => null }))
vi.mock('@/components/molecules/LocaleSwitcher', () => ({ LocaleSwitcher: () => null }))
vi.mock('@/hooks/useOrgLocales', () => ({ useOrgLocales: () => ({ primaryLocale: 'id', isLoading: false }) }))
vi.mock('@/services/catalog.service', () => ({ productInventoryService: { set: vi.fn() } }))
vi.mock('@/services/content.service', () => ({ productsService: { getById, create: vi.fn(), update: vi.fn(), upsertTranslation: vi.fn() } }))
vi.mock('@/modules/offerings/OfferingPanel', () => ({ OfferingPanel: ({ productId }: { productId: string }) => <section data-testid="offering-panel">links for {productId}</section> }))
for (const name of ['ProductInformationForm', 'CategorySelector', 'BrandSelector', 'CollectionMultiSelect', 'CampaignMultiSelect', 'DynamicAttributeForm',
  'ProductMediaUploader', 'InventoryEditor', 'ProductPromotionsCard', 'PricingForm', 'ShippingForm', 'SeoForm', 'SizingForm']) {
  vi.doMock(`../components/${name}`, () => ({ [name]: () => <div data-testid={name} /> }))
}

const STEPS = ['Category & Brand', 'Attributes', 'Media', 'Variants', 'Sizing', 'Pricing', 'Shipping', 'SEO']

async function open(path: string) {
  const { default: Page } = await import('../ProductWizardPage')
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/products/new" element={<Page />} />
          <Route path="/products/:id/edit" element={<Page />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Related services placement in the product editor', () => {
  beforeEach(() => {
    cleanup(); vi.resetModules()
    getById.mockReset().mockResolvedValue({ id: 'p1', slug: 'kit', product_type: 'product', status: 'draft', translations: [], tags: [], images: [] })
  })

  it('shows on the Information step of a saved product', async () => {
    await open('/products/p1/edit')
    expect((await screen.findByTestId('offering-panel')).textContent).toBe('links for p1')
    expect(screen.getByTestId('ProductInformationForm')).toBeTruthy()
  })

  it('is gone from every other step', async () => {
    await open('/products/p1/edit')
    await screen.findByTestId('offering-panel')
    for (const label of STEPS) {
      fireEvent.click(screen.getByRole('button', { name: label }))
      expect(screen.queryByTestId('offering-panel'), label).toBeNull()
    }
    fireEvent.click(screen.getByRole('button', { name: 'Information' }))
    expect(await screen.findByTestId('offering-panel')).toBeTruthy()
  })

  it('on a new product asks to save first instead of showing the panel', async () => {
    await open('/products/new')
    expect(await screen.findByText('Save the product first to link related services.')).toBeTruthy()
    expect(screen.queryByTestId('offering-panel')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Pricing' }))
    await waitFor(() => expect(screen.queryByText('Save the product first to link related services.')).toBeNull())
  })
})
