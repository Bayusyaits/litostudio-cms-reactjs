import { http } from '@litostudio/ui-cms'
import type { ApiResponse, PaginatedResponse, ListParams, BulkUpdateRequest, BulkDeleteRequest, BulkUpdateResponse, BulkDeleteResponse } from '@/types/api.types'
import type { ReportResult } from '@/types/reports.types'
import type { Story, StoryCreateRequest, StoryUpdateRequest, JournalPost, JournalCreateRequest, JournalUpdateRequest, BlogPost, BlogCreateRequest, BlogUpdateRequest, PortfolioItem, PortfolioCreateRequest, PortfolioUpdateRequest, NewsPost, NewsCreateRequest, NewsUpdateRequest, ArticlePost, ArticleCreateRequest, ArticleUpdateRequest, GalleryItem, GalleryCreateRequest, GalleryUpdateRequest, Destination, Brand, Product, ProductCreateRequest, ProductUpdateRequest, Collection, CollectionCreateRequest, CollectionUpdateRequest, Review, ReviewUpdateRequest, Faq, FaqCreateRequest, FaqUpdateRequest, FaqCategory, FaqCategoryCreateRequest, FaqCategoryUpdateRequest, Service, ServiceCreateRequest, ServiceUpdateRequest, Testimonial, TestimonialCreateRequest, TestimonialUpdateRequest, Feedback, FeedbackCreateRequest, FeedbackUpdateRequest, PricingPackage, PricingCreateRequest, PricingUpdateRequest, HeroSlide, HeroSlideCreateRequest, HeroSlideUpdateRequest, Comment, CommentUpdateRequest, Campaign, CampaignCreateRequest, CampaignUpdateRequest, SeoMetadata, SeoSaveRequest, Promotion, PromotionCreateRequest, PromotionUpdateRequest, PromotionScope, TeamMember, TeamMemberCreateRequest, TeamMemberUpdateRequest, JobPosting, JobPostingCreateRequest, JobPostingUpdateRequest } from '@/types/content.types'
import type { Order, UpdateOrderStatusRequest, NewsletterSubscriber, UpdateNewsletterStatusRequest, ContactMessage } from '@/types/commerce.types'

// ── Generic content service factory ─────────────────────────────────────

type ExtraListParams = { site_id?: string; category_id?: string; is_featured?: boolean; type?: string; feedback_type?: 'review' | 'testimonial' }

function buildParams(params: ListParams & ExtraListParams): Record<string, string> {
  const q: Record<string, string> = {}
  if (params.page)    q.page    = String(params.page)
  if (params.limit)   q.limit   = String(params.limit)
  if (params.search)  q.search  = params.search
  if (params.status)  q.status  = params.status
  if (params.sort)    q.sort    = params.sort
  if (params.order)   q.order   = params.order
  if (params.site_id) q.site_id = params.site_id
  // FAQs-only filters — harmless no-ops for every other resource's backend
  // route, which simply ignores unrecognized query params.
  if (params.category_id)          q.category_id  = params.category_id
  if (params.is_featured !== undefined) q.is_featured = String(params.is_featured)
  // 2026-07-25 bug fix (QA audit, High #6): productsService (built on this
  // generic factory) never sent `type` at all — the backend's `q.type`
  // product_type filter existed but was unreachable, so ProductsPageView
  // silently applied it only to the already-fetched page instead. Adding it
  // here is a harmless no-op for every other resource's route.
  if (params.type)    q.type    = params.type
  if (params.feedback_type) q.feedback_type = params.feedback_type
  return q
}

/**
 * Generic report client for a module's `/reports/*` sub-routes (2026-07-26 —
 * Products + Orders Reports, embedded in each module's existing CMS page
 * rather than a new top-level menu item, per instruction). One factory
 * shared by both modules instead of hand-writing getX/downloadX per report.
 *
 *   getReport('sales', { from_date, to_date })       -> ReportResult (on-page table)
 *   downloadReport('sales', { from_date, to_date }, 'laporan-penjualan.xlsx') -> triggers a file download
 */
function createReportClient(basePath: string) {
  return {
    async getReport(reportName: string, params: Record<string, string | number | undefined> = {}) {
      const query: Record<string, string> = {}
      for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') query[k] = String(v)
      const data = await http.get<ApiResponse<ReportResult>>(`${basePath}/reports/${reportName}`, { params: query })
      return data.data
    },

    async downloadReport(reportName: string, params: Record<string, string | number | undefined>, filename: string) {
      const query: Record<string, string> = { format: 'xlsx' }
      for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') query[k] = String(v)
      const blob = await http.get<Blob>(`${basePath}/reports/${reportName}`, { params: query, responseType: 'blob' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    },
  }
}

/**
 * Generic CRUD service for a named backend path.
 * Used by modules with their own dedicated backend routes
 * (e.g. /products, /collections, /feedbacks, /campaigns).
 */
function createContentService<Entity, CreateDTO, UpdateDTO>(basePath: string) {
  return {
    async getList(params?: ListParams & ExtraListParams) {
      const query = params ? new URLSearchParams(buildParams(params)).toString() : ''
      const url = query ? `${basePath}?${query}` : basePath
      const data = await http.get<PaginatedResponse<Entity>>(url)
      return data
    },

    async getById(id: string) {
      const data = await http.get<ApiResponse<Entity>>(`${basePath}/${id}`)
      return data.data
    },

    async create(payload: CreateDTO) {
      const data = await http.post<ApiResponse<Entity>>(basePath, payload)
      return data.data
    },

    async update(id: string, payload: UpdateDTO) {
      const data = await http.patch<ApiResponse<Entity>>(`${basePath}/${id}`, payload)
      return data.data
    },

    async remove(id: string) {
      await http.delete(`${basePath}/${id}`)
    },

    async bulkUpdate(payload: BulkUpdateRequest) {
      const data = await http.patch<BulkUpdateResponse>(`${basePath}/bulk`, payload)
      return data
    },

    async bulkDelete(payload: BulkDeleteRequest) {
      const data = await http.delete<BulkDeleteResponse>(`${basePath}/bulk`, payload)
      return data
    },

    async upsertTranslation(id: string, locale: string, payload: Record<string, unknown>) {
      const data = await http.put<ApiResponse<unknown>>(`${basePath}/${id}/translations/${locale}`, payload)
      return data.data
    },
  }
}

/**
 * Service factory for content types stored in the unified `content_items` table.
 * All data lives at /api/v1/cms/content/items with a `type` query param.
 *
 * - GET list:   injects `type=<contentType>` automatically
 * - POST:       injects `content_type: <contentType>` into the body
 * - PATCH/PUT/DELETE: use item ID — no type injection needed
 *
 * Correct for: story, journal, gallery, destination, hero
 */
function createContentItemService<Entity, CreateDTO, UpdateDTO>(contentType: string) {
  const BASE = '/api/v1/cms/content/items'

  return {
    async getList(params?: ListParams & { site_id?: string }) {
      const q = buildParams(params ?? {})
      q.type = contentType
      const url = `${BASE}?${new URLSearchParams(q).toString()}`
      const data = await http.get<PaginatedResponse<Entity>>(url)
      return data
    },

    async getById(id: string) {
      const data = await http.get<ApiResponse<Entity>>(`${BASE}/${id}`)
      return data.data
    },

    async create(payload: CreateDTO) {
      const data = await http.post<ApiResponse<Entity>>(BASE, { ...(payload as Record<string, unknown>), content_type: contentType })
      return data.data
    },

    async update(id: string, payload: UpdateDTO) {
      const data = await http.patch<ApiResponse<Entity>>(`${BASE}/${id}`, payload)
      return data.data
    },

    async remove(id: string) {
      await http.delete(`${BASE}/${id}`)
    },

    async bulkUpdate(payload: BulkUpdateRequest) {
      const data = await http.patch<BulkUpdateResponse>(`${BASE}/bulk`, payload)
      return data
    },

    async bulkDelete(payload: BulkDeleteRequest) {
      const data = await http.delete<BulkDeleteResponse>(`${BASE}/bulk`, payload)
      return data
    },

    async upsertTranslation(id: string, locale: string, payload: Record<string, unknown>) {
      const data = await http.put<ApiResponse<unknown>>(`${BASE}/${id}/translations/${locale}`, payload)
      return data.data
    },
  }
}

// ── Module-specific services ──────────────────────────────────────────────
//
// Routing legend (verified from backend routes.ts + migration history):
//   content_items table  → /api/v1/cms/content/items  (via createContentItemService)
//   feedbacks table      → /api/v1/cms/content/feedbacks
//   products table       → /api/v1/cms/content/products
//   collections table    → /api/v1/cms/content/collections
//   campaigns table      → /api/v1/cms/content/campaigns
//   faqs table           → /api/v1/cms/content/faqs
//   orders table         → /api/v1/cms/content/orders
//   comments table       → /api/v1/cms/content/comments
//   newsletter table     → /api/v1/cms/content/newsletter

// Stories, Journal, Blog, Portfolio, Gallery, Destinations, Hero → content_items (type filter)
export const storiesService       = createContentItemService<Story,          StoryCreateRequest,       StoryUpdateRequest>(      'story')
export const journalService       = createContentItemService<JournalPost,    JournalCreateRequest,     JournalUpdateRequest>(    'journal')
// 2026-08-10 (user-requested independence split): Blog and Portfolio used to
// be website-only aliases of Story data (no CMS presence at all). Now full
// siblings of Story/Journal — own content_type, own service instance, own
// CMS module (modules/blog, modules/portfolio) — same factory, same pattern.
export const blogService          = createContentItemService<BlogPost,       BlogCreateRequest,        BlogUpdateRequest>(       'blog')
export const portfolioService     = createContentItemService<PortfolioItem,  PortfolioCreateRequest,   PortfolioUpdateRequest>(  'portfolio')
// 2026-08-10 (user-requested independence split, follow-up to Blog/
// Portfolio): News used to be a website-only alias of Journal data (no CMS
// presence at all). Article existed only as an unused content_types seed
// row. Both are now full siblings of Story/Journal/Blog/Portfolio — own
// content_type, own service instance, own CMS module (modules/news,
// modules/article) — same factory, same pattern.
export const newsService          = createContentItemService<NewsPost,       NewsCreateRequest,        NewsUpdateRequest>(       'news')
export const articleService       = createContentItemService<ArticlePost,    ArticleCreateRequest,     ArticleUpdateRequest>(    'article')
export const galleryService       = createContentItemService<GalleryItem,    GalleryCreateRequest,     GalleryUpdateRequest>(    'gallery')
export const destinationsService  = createContentItemService<Destination,    Record<string,unknown>,   Record<string,unknown>>(  'destination')
export const brandsService        = createContentItemService<Brand,          Record<string,unknown>,   Record<string,unknown>>(  'brand')
export const heroService          = createContentItemService<HeroSlide,      HeroSlideCreateRequest,   HeroSlideUpdateRequest>(  'hero')

// Reviews & Testimonials → feedbacks table
export const reviewsService       = createContentService<Review,         Record<string,unknown>,    ReviewUpdateRequest>(       '/api/v1/cms/content/feedbacks')
export const testimonialsService  = createContentService<Testimonial,    TestimonialCreateRequest,  TestimonialUpdateRequest>(  '/api/v1/cms/content/feedbacks')
export const feedbacksService     = createContentService<Feedback,       FeedbackCreateRequest,     FeedbackUpdateRequest>(     '/api/v1/cms/content/feedbacks')

// Services → products table (product_type='service'); Pricing → pricing_packages
export const servicesService      = createContentService<Service,        ServiceCreateRequest,      ServiceUpdateRequest>(      '/api/v1/cms/content/products')
export const pricingService       = createContentService<PricingPackage, PricingCreateRequest,      PricingUpdateRequest>(      '/api/v1/cms/content/pricing/packages')

// Dedicated routes
export const productsService      = { ...createContentService<Product, ProductCreateRequest, ProductUpdateRequest>('/api/v1/cms/content/products'), ...createReportClient('/api/v1/cms/content/products') }
// Categories: reuse the existing `categoryService` from taxonomy.service.ts
// (the dedicated Categories CMS module at /categories) — do NOT add a
// second category client here. See taxonomy.service.ts for details.
export const collectionsService   = {
  ...createContentService<Collection, CollectionCreateRequest, CollectionUpdateRequest>('/api/v1/cms/content/collections'),
  // 2026-08-27 (collections-audit-2026-08-27.md Phase C): the backend's
  // POST /:id/items (add) has existed and worked since collections.routes.ts
  // was built; DELETE /:id/items/:itemId (remove) was added alongside this
  // panel (same audit doc, Phase C prerequisite) — neither was ever called
  // from anywhere in the CMS, which is the actual root cause of collections
  // showing zero items on the storefront despite "being added" in the CMS.
  async addItem(collectionId: string, payload: { item_id: string; item_type: string; sort_order?: number }) {
    const data = await http.post<ApiResponse<{ id: string; item_id: string; item_type: string; sort_order: number }>>(
      `/api/v1/cms/content/collections/${collectionId}/items`, payload,
    )
    return data.data
  },
  async removeItem(collectionId: string, collectionItemId: string) {
    await http.delete(`/api/v1/cms/content/collections/${collectionId}/items/${collectionItemId}`)
  },
  // 2026-08-27 (collections-audit-2026-08-27.md Phase D): CollectionMultiSelect
  // needs to (a) search collections by name and (b) find which collections a
  // given Product/Service/Portfolio item already belongs to. The generic
  // getList() above can't do either — its `search` param is silently
  // dropped by this resource's backend route (nothing reads `q.search`,
  // only `q.q` — same mismatch across list() callers isn't touched here to
  // avoid changing other services' behavior), and `item_id` isn't part of
  // ExtraListParams at all. Both call the backend directly instead.
  async searchByName(siteId: string, q: string, collectionType = 'collection') {
    const params: Record<string, string> = { site_id: siteId, type: collectionType, limit: '20' }
    if (q.trim()) params.q = q.trim()
    const data = await http.get<PaginatedResponse<Collection>>(
      `/api/v1/cms/content/collections?${new URLSearchParams(params).toString()}`,
    )
    return data
  },
  async getForItem(siteId: string, itemId: string, itemType = 'product') {
    const params = new URLSearchParams({ site_id: siteId, item_id: itemId, item_type: itemType, limit: '100' })
    const data = await http.get<PaginatedResponse<Collection & { matched_item_id: string }>>(
      `/api/v1/cms/content/collections?${params.toString()}`,
    )
    return data
  },
}
export const faqsService          = createContentService<Faq,            FaqCreateRequest,          FaqUpdateRequest>(          '/api/v1/cms/content/faqs')
// 2026-08-11 (Our Team / Careers build) — bespoke tables, same factory usage
// as faqsService above (backend module mirrors faqs.routes.ts exactly).
export const teamMembersService    = createContentService<TeamMember,     TeamMemberCreateRequest,   TeamMemberUpdateRequest>(   '/api/v1/cms/content/team-members')
export const careersService        = createContentService<JobPosting,     JobPostingCreateRequest,   JobPostingUpdateRequest>(   '/api/v1/cms/content/careers')
// FAQ categories — its own small table (faq_categories), not the generic
// `categories` taxonomy used by products; see faq_categories migration
// comment for why these are kept separate. GET here returns a plain array
// (ApiResponse<FaqCategory[]>), not a paginated list, so this is a
// hand-written client rather than createContentService's getList (which
// expects a `{data, meta}` paginated shape).
export const faqCategoriesService = {
  async getList(site_id: string) {
    const data = await http.get<ApiResponse<FaqCategory[]>>(`/api/v1/cms/content/faq-categories?${new URLSearchParams({ site_id })}`)
    return data.data
  },
  async create(payload: FaqCategoryCreateRequest) {
    const data = await http.post<ApiResponse<FaqCategory>>('/api/v1/cms/content/faq-categories', payload)
    return data.data
  },
  async update(id: string, payload: FaqCategoryUpdateRequest) {
    const data = await http.patch<ApiResponse<FaqCategory>>(`/api/v1/cms/content/faq-categories/${id}`, payload)
    return data.data
  },
  async remove(id: string) {
    await http.delete(`/api/v1/cms/content/faq-categories/${id}`)
  },
}
export const commentsService      = createContentService<Comment,        Record<string,unknown>,    CommentUpdateRequest>(      '/api/v1/cms/content/comments')

// Promotions (coupon/campaign/promo discount engine) — hand-written, not
// createContentService, for two reasons verified against
// apps/backend/src/modules/promotions/promotions.routes.ts:
//   1. The list route paginates on `page`/`per_page`, not the generic
//      client's `page`/`limit` — buildParams() above never sends
//      `per_page`, so going through createContentService would silently
//      cap every list at the backend's default per_page=20 with no way
//      for the caller to request a different page size.
//   2. Promotions have a scopes sub-resource
//      (POST/DELETE /:id/scopes) with no equivalent on the generic factory.
const PROMOTIONS_BASE = '/api/v1/cms/content/promotions'

// The generic PaginatedResponse<T>/PaginationMeta types (api.types.ts)
// declare camelCase `limit`/`totalPages`, but this route's actual runtime
// response (verified against promotions.routes.ts:190) returns snake_case
// `per_page`/`total_pages` — same as collections' and every other
// dedicated-route backend response in this codebase. Using an accurate
// local type here instead of the generic one, rather than typing against
// fields that don't actually exist in the response body.
export interface PromotionListResponse {
  success: boolean
  data: Promotion[]
  meta: { total: number; page: number; per_page: number; total_pages: number }
}

export const promotionsService = {
  async getList(params: { site_id?: string; page?: number; per_page?: number; type?: string; status?: string; search?: string }) {
    const q: Record<string, string> = {}
    if (params.site_id) q.site_id = params.site_id
    if (params.page)    q.page    = String(params.page)
    if (params.per_page) q.per_page = String(params.per_page)
    if (params.type)    q.type    = params.type
    if (params.status)  q.status  = params.status
    // BUG FIX (2026-09-09, scanner-feature audit): `search` was accepted by
    // the backend's promotions-admin list route (`q.search` -> `.or('name.
    // ilike...,code.ilike...')`) but never sent from here -- the Promotions
    // search box updated `filter.search` and re-fetched, yet always got
    // back the exact same unfiltered page, silently doing nothing. Real,
    // pre-existing gap, not something introduced by the scanner work; found
    // because the scanner's "multiple results" path relies on this same
    // text search to narrow the list.
    if (params.search)  q.search  = params.search
    const query = new URLSearchParams(q).toString()
    return http.get<PromotionListResponse>(`${PROMOTIONS_BASE}${query ? `?${query}` : ''}`)
  },
  async getById(id: string) {
    const data = await http.get<ApiResponse<Promotion>>(`${PROMOTIONS_BASE}/${id}`)
    return data.data
  },
  async create(payload: PromotionCreateRequest) {
    const data = await http.post<ApiResponse<Promotion>>(PROMOTIONS_BASE, payload)
    return data.data
  },
  async update(id: string, payload: PromotionUpdateRequest) {
    const data = await http.patch<ApiResponse<Promotion>>(`${PROMOTIONS_BASE}/${id}`, payload)
    return data.data
  },
  async remove(id: string) {
    await http.delete(`${PROMOTIONS_BASE}/${id}`)
  },
  async addScope(promotionId: string, target: { product_id?: string; collection_id?: string }) {
    const data = await http.post<ApiResponse<PromotionScope>>(`${PROMOTIONS_BASE}/${promotionId}/scopes`, target)
    return data.data
  },
  async removeScope(promotionId: string, scopeId: string) {
    await http.delete(`${PROMOTIONS_BASE}/${promotionId}/scopes/${scopeId}`)
  },
}
export const campaignsService     = {
  ...createContentService<Campaign, CampaignCreateRequest, CampaignUpdateRequest>('/api/v1/cms/content/campaigns'),
  // CMS-FORM-STANDARDIZATION-2026-09-08: campaign_items linking, mirroring
  // collectionsService.addItem/removeItem above — same shape, same backend
  // pattern (campaigns.items.routes.ts), so CampaignItemsPanel can reuse
  // CollectionItemsPanel's structure directly.
  async addItem(campaignId: string, payload: { item_id: string; item_type: string; sort_order?: number }) {
    const data = await http.post<ApiResponse<{ id: string; item_id: string; item_type: string; sort_order: number }>>(
      `/api/v1/cms/content/campaigns/${campaignId}/items`, payload,
    )
    return data.data
  },
  async removeItem(campaignId: string, campaignItemId: string) {
    await http.delete(`/api/v1/cms/content/campaigns/${campaignId}/items/${campaignItemId}`)
  },
  // CampaignMultiSelect (Product/Service edit form → "which campaigns is
  // this in") needs the same search + reverse-lookup shapes
  // collectionsService.searchByName/getForItem provide above. Campaigns'
  // generic list route can't do either (see campaigns.items.routes.ts's
  // GET /search comment), so both hit that bespoke endpoint directly
  // instead of the generic getList() above.
  async searchByName(siteId: string, q: string) {
    const params: Record<string, string> = { site_id: siteId, limit: '20' }
    if (q.trim()) params.q = q.trim()
    const data = await http.get<PaginatedResponse<Campaign>>(
      `/api/v1/cms/content/campaigns/search?${new URLSearchParams(params).toString()}`,
    )
    return data
  },
  async getForItem(siteId: string, itemId: string, itemType = 'product') {
    const params = new URLSearchParams({ site_id: siteId, item_id: itemId, item_type: itemType, limit: '100' })
    const data = await http.get<PaginatedResponse<Campaign & { matched_item_id: string }>>(
      `/api/v1/cms/content/campaigns/search?${params.toString()}`,
    )
    return data
  },
}

// ── Commerce services ─────────────────────────────────────────────────────────

// Orders use a custom updateStatus endpoint (PATCH /:id/status)
const _ordersBase = createContentService<Order, Record<string,unknown>, Record<string,unknown>>('/api/v1/cms/content/orders')
const _ordersReports = createReportClient('/api/v1/cms/content/orders')
export interface PaymentAccount { bank_name: string; account_number: string; account_name: string }
export interface CheckoutOptions {
  couriers: string[]
  /** Online payment channels offered on the payment page; empty = all. */
  channels: string[]
  accounts: PaymentAccount[]
  courier_catalog: { code: string; name: string }[]
  channel_catalog: { code: string; name: string }[]
  courier_on_plan: boolean
  online_on_plan: boolean
}

export const ordersService = {
  ..._ordersBase,
  ..._ordersReports,
  async updateStatus(id: string, payload: UpdateOrderStatusRequest) {
    const data = await http.patch<ApiResponse<Order>>(`/api/v1/cms/content/orders/${id}/status`, payload)
    return data.data
  },
  refreshTracking(id: string) {
    return http.post(`/api/v1/cms/content/orders/${id}/tracking/refresh`, {})
  },
  confirmPayment(id: string) {
    return http.post(`/api/v1/cms/content/orders/${id}/confirm-payment`, {})
  },
  async banks() {
    return (await http.get<ApiResponse<{ name: string; code: string; short_name: string | null }[]>>('/api/v1/cms/wilayah/banks')).data
  },
  async checkoutOptions(siteId: string) {
    return (await http.get<ApiResponse<CheckoutOptions>>(`/api/v1/cms/content/orders/checkout-options?site_id=${siteId}`)).data
  },
  saveCheckoutOptions(body: { site_id: string } & Partial<Pick<CheckoutOptions, 'couriers' | 'channels' | 'accounts'>>) {
    return http.put('/api/v1/cms/content/orders/checkout-options', body)
  },
}

export const newsletterService = createContentService<NewsletterSubscriber, Record<string,unknown>, UpdateNewsletterStatusRequest>('/api/v1/cms/content/newsletter')

// ── SEO service ───────────────────────────────────────────────────────────────

export const seoService = {
  async get(siteId: string, pageType = 'site', locale = 'id') {
    const q = new URLSearchParams({ page_type: pageType, locale }).toString()
    const data = await http.get<{ success: boolean; data: SeoMetadata }>(`/api/v1/cms/sites/${siteId}/seo?${q}`)
    return data.data
  },
  async save(siteId: string, payload: SeoSaveRequest) {
    return http.put<{ success: boolean; message: string }>(`/api/v1/cms/sites/${siteId}/seo`, payload)
  },
}

// ── Messages (contact_submissions) ────────────────────────────────────────────
// Read-only from CMS — contact module owns mutations
export const messagesService = {
  async getList(params?: ListParams & { site_id?: string }) {
    const q: Record<string, string> = {}
    if (params?.page)    q.page    = String(params.page)
    if (params?.limit)   q.limit   = String(params.limit)
    if (params?.search)  q.search  = params.search
    if (params?.status)  q.status  = params.status
    if (params?.site_id) q.site_id = params.site_id
    const qs = new URLSearchParams(q).toString()
    const url = qs ? `/api/v1/cms/contact?${qs}` : '/api/v1/cms/contact'
    return http.get<PaginatedResponse<ContactMessage>>(url)
  },
  async getById(id: string) {
    const data = await http.get<ApiResponse<ContactMessage>>(`/api/v1/cms/contact/${id}`)
    return data.data
  },
  async markRead(id: string) {
    const data = await http.patch<ApiResponse<ContactMessage>>(`/api/v1/cms/contact/${id}`, { status: 'read' })
    return data.data
  },
  async markReplied(id: string) {
    const data = await http.patch<ApiResponse<ContactMessage>>(`/api/v1/cms/contact/${id}`, { status: 'replied' })
    return data.data
  },
  async remove(id: string) {
    await http.delete(`/api/v1/cms/contact/${id}`)
  },
}
