import type { ContentStatus } from './api.types'

// ── Translation shape ─────────────────────────────────────────────────────

export interface Translation {
  locale: string
  title: string
  excerpt?: string
  body?: unknown  // JSONB from Tiptap
  meta_title?: string
  meta_description?: string
}

// 2026-07-25 (QA audit, Products Critical #1 fix follow-up): `product_
// translations` has a genuinely different column set than the generic
// `Translation` shape above — `name`/`description`, not `title`/`excerpt`
// (see migrations/004_products.sql / DB.sql). ProductWizardPage.tsx reads
// `t?.name`/`t?.description` off Product.translations, which is real and
// correct against the actual database and the backend's read path
// (products.routes.ts embeds `translations:product_translations(*)`) — but
// typing it as `Translation[]` made that a compile error since `Translation`
// doesn't declare either field. Dedicated type instead of loosening
// `Translation` itself, since Story/Journal/etc. genuinely don't have these
// columns and shouldn't gain them just to satisfy Product's usage.
export interface ProductTranslation {
  locale: string
  name?: string
  description?: string
  excerpt?: string
  meta_title?: string
  meta_description?: string
}

// ── Story ─────────────────────────────────────────────────────────────────

export interface Story {
  id: string
  site_id: string
  slug: string
  category: string | null
  location: string | null
  region: string | null
  cover_image: string | null
  images: string[]
  camera: string | null
  tags: string[]
  read_time: number | null
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  sort_order: number
  view_count?: number
  created_at: string
  updated_at: string
  translations: (Translation & { subtitle?: string })[]
  // Index signature — lets this satisfy EnterpriseDataTable's
  // `T extends Record<string, unknown>` generic constraint (an `interface`
  // without one isn't structurally assignable to a Record type, even though
  // every declared property already is). Same convention as
  // apps/cms-superadmin/src/types/api.types.ts's SAOrganization/SAUser.
  [key: string]: unknown
}

export interface StoryCreateRequest {
  site_id?: string
  slug: string
  category?: string
  location?: string
  region?: string
  cover_image?: string
  tags?: string[]
  is_featured?: boolean
  status?: ContentStatus
  translation: {
    locale: string
    title: string
    excerpt?: string
    body?: unknown
  }
}

export interface StoryUpdateRequest extends Partial<StoryCreateRequest> {}

// ── Journal ───────────────────────────────────────────────────────────────

export interface JournalPost {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  read_time: number | null
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface JournalCreateRequest {
  site_id?: string
  slug: string
  category?: string
  cover_image?: string
  is_featured?: boolean
  status?: ContentStatus
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface JournalUpdateRequest extends Partial<JournalCreateRequest> {}

// ── Blog ──────────────────────────────────────────────────────────────────
// 2026-08-10 (user-requested independence split): Blog is its own
// content_type ('blog', seeded in content_types by migrations/003_content.sql)
// stored in the same unified content_items/content_translations tables as
// Story/Journal/Gallery — same pattern, fully independent CMS module/service/
// website data layer. No longer an alias of Story data. Shape mirrors
// JournalPost (category + is_featured, no story-only fields like location/
// region/camera).

export interface BlogPost {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  read_time: number | null
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface BlogCreateRequest {
  site_id?: string
  slug: string
  category?: string
  cover_image?: string
  is_featured?: boolean
  status?: ContentStatus
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface BlogUpdateRequest extends Partial<BlogCreateRequest> {}

// ── Portfolio ─────────────────────────────────────────────────────────────
// 2026-08-10 (user-requested independence split): Portfolio is its own
// content_type ('portfolio', added by migrations/20260810130000_split_blog_
// portfolio_from_stories.sql) — same table, own CMS module/service/website
// data layer, independent from Story and Blog.

export interface PortfolioItem {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  read_time: number | null
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface PortfolioCreateRequest {
  site_id?: string
  slug: string
  category?: string
  cover_image?: string
  is_featured?: boolean
  status?: ContentStatus
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface PortfolioUpdateRequest extends Partial<PortfolioCreateRequest> {}

// ── News ──────────────────────────────────────────────────────────────────
// 2026-08-10 (user-requested independence split, follow-up to Blog/
// Portfolio): News is its own content_type ('news', already seeded in
// content_types by 003_content.sql, activated by migrations/20260810150000_
// split_news_article_from_journal.sql), stored in the same unified
// content_items/content_translations tables. No longer a website-only alias
// of Journal data. Shape mirrors JournalPost/BlogPost exactly.

export interface NewsPost {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  read_time: number | null
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface NewsCreateRequest {
  site_id?: string
  slug: string
  category?: string
  cover_image?: string
  is_featured?: boolean
  status?: ContentStatus
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface NewsUpdateRequest extends Partial<NewsCreateRequest> {}

// ── Article ───────────────────────────────────────────────────────────────
// 2026-08-10 (user-requested independence split): Article is its own
// content_type ('article', seeded in content_types by 003_content.sql but
// unused until migrations/20260810150000_split_news_article_from_journal.sql
// activated it), stored in the same unified content_items/content_translations
// tables. Unlike News, Article never aliased anything — it's a brand new
// independent module starting from zero rows. Shape mirrors JournalPost/
// BlogPost/News exactly (same editorial-content field set).

export interface ArticlePost {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  read_time: number | null
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  sort_order: number
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface ArticleCreateRequest {
  site_id?: string
  slug: string
  category?: string
  cover_image?: string
  is_featured?: boolean
  status?: ContentStatus
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface ArticleUpdateRequest extends Partial<ArticleCreateRequest> {}

// ── Gallery ───────────────────────────────────────────────────────────────
//
// 2026-07-09 fix: this used to model the OLD dedicated `gallery_items` table
// (image_url, story_id, aspect_ratio as real columns). Gallery moved to the
// unified `content_items` table (content_type='gallery') — see
// content.service.ts galleryService (createContentItemService) and backend
// content.routes.ts. content_items has NO image_url/story_id/aspect_ratio
// columns; the real shape is cover_image + a generic `extra` JSONB (where
// aspect_ratio, photographer, shoot_date, shots, shutterstock live — see
// apps/website/composables/repositories/useGalleryRepository.ts for the
// public-site read side of the same convention). GalleryPageView.tsx was
// reading `item.image_url`, which is always undefined against the real API
// — the admin gallery grid never actually rendered images. Fixed alongside.

export interface GalleryItem {
  id: string
  site_id: string
  slug: string
  cover_image: string | null
  category: string | null
  location: string | null
  region: string | null
  tags: string[]
  is_featured: boolean
  status: ContentStatus
  sort_order: number
  /** aspect_ratio, photographer, shoot_date, shots, shutterstock, etc. */
  extra?: Record<string, unknown>
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface GalleryCreateRequest {
  slug: string
  cover_image?: string
  category?: string
  location?: string
  region?: string
  tags?: string[]
  is_featured?: boolean
  status?: ContentStatus
  extra?: Record<string, unknown>
  translation: { locale: string; title: string; excerpt?: string }
}

export interface GalleryUpdateRequest extends Partial<GalleryCreateRequest> {}

// ── Destination ───────────────────────────────────────────────────────────
//
// 2026-07-09 fix: island/province/country/lat/lng are NOT real content_items
// columns (confirmed against DB.sql) — only category/location/region/tags
// are first-class; everything else destination-specific lives in `extra`
// JSONB (see content.routes.ts:230 "island isn't a first-class column — it
// lives in extra.island"). They're kept here as a flattened convenience
// shape for callers, but SimpleContentEditorPage.tsx must read/write them
// via `extra`, not as top-level PATCH/POST fields (sending them top-level
// causes a Postgres "column does not exist" error — see fix in that file).

export interface Destination {
  id: string
  site_id: string
  slug: string
  island: string | null
  region: string | null
  province: string | null
  country: string | null
  lat: number | null
  lng: number | null
  cover_image: string | null
  is_featured: boolean
  status: ContentStatus
  sort_order: number
  /** island, province, country, lat, lng, shots, etc. live here on the wire. */
  extra?: Record<string, unknown>
  created_at: string
  updated_at: string
  translations: (Translation & { name?: string; description?: string })[]
}

// ── Brand ─────────────────────────────────────────────────────────────────
//
// content_items table, content_type='brand' — payment/courier logos shown
// in the site footer (see migrations/082_seed_brand_content_type.sql).
// `category` is a first-class content_items column (free text — e.g.
// 'payment' | 'courier', but not a closed set: more categories can be added
// just by typing a new value, same convention as story/journal category).
// `link_url` is brand-specific and NOT a real content_items column, so it
// lives in the generic `extra` JSONB, same as destinations' island/province/etc.

export interface Brand {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  is_featured: boolean
  status: ContentStatus
  sort_order: number
  /** link_url lives here on the wire. */
  extra?: Record<string, unknown>
  created_at: string
  updated_at: string
  translations: Translation[]
}

// ── Product ───────────────────────────────────────────────────────────────

export type ProductType = 'product' | 'service' | 'package'

export type ProductCategory =
  | 'fashion'
  | 'skincare'
  | 'beauty'
  | 'accessories'
  | 'food_beverage'
  | 'other'

export type ProductGender = 'men' | 'women' | 'unisex'

export type ProductSkinType = 'oily' | 'dry' | 'combination' | 'sensitive' | 'all'

export interface ProductExtra {
  /** High-level category for category-aware fields */
  category?:   ProductCategory | string | null
  /** Brand name — registered or free-text */
  brand?:      string | null
  /** Fashion: selected sizes */
  sizes?:      string[]
  /** Fashion: target gender */
  gender?:     ProductGender | string | null
  /** Skincare / Beauty: skin type */
  skin_type?:  ProductSkinType | string | null
  /** Skincare: volume / size e.g. "100ml" */
  volume?:     string | null
  /** Beauty: shade name */
  shade?:      string | null
  /** Beauty / Accessories: color */
  color?:      string | null
  /** Accessories: material */
  material?:   string | null
  /**
   * "Tabel Ukuran" size chart (2026-08-24) — merchant-built table shown on
   * the storefront PDP. `has_size_guide` gates display independently of
   * whether `size_guide` itself is populated, so toggling it off in the CMS
   * hides the chart without discarding a table the merchant already built.
   * See apps/website/composables/useSizeGuide.ts for the shared shape this
   * mirrors on the storefront side.
   */
  has_size_guide?: boolean
  size_guide?: {
    columns: Array<{ key: string; label: string; unit?: string }>
    rows: Array<Record<string, string>>
  } | null
  /** Arbitrary extra attributes */
  [key: string]: unknown
}

export interface Product {
  id: string
  site_id: string
  slug: string
  name: string
  product_type: ProductType
  price: number | null
  compare_at_price?: number | null
  /** Editors and above only; the server leaves it out for viewers. */
  cost_price?: number | string | null
  currency?: string | null
  is_featured?: boolean
  tags?: string[]
  extra?: ProductExtra | null
  sort_order: number
  status: ContentStatus
  /** Real FK -> categories.id (migration 085). Single category per product. */
  category_id?: string | null
  /** Soft ref -> content_items.id where content_type='brand' AND category='product' (migration 085, no DB FK — polymorphic table). */
  brand_id?: string | null
  /** True for a downloadable/digital-only good — no shipping step in checkout (Task #28). */
  is_digital?: boolean
  /** Public CDN URL to the downloadable file, sent in the order-paid email when is_digital=true (migration 094). */
  digital_file_url?: string | null
  /** False when there's no tracked inventory row at all (services/packages, or physical products with stock tracking off) — UI should show a neutral "—", not "0 in stock". */
  stock_tracked?: boolean
  /** Sum of available (quantity - reserved) across every tracked inventory row (product-level + variants). null when stock_tracked is false. */
  stock_total?: number | null
  /** Added alongside execution-plan-variants-mass-upload-pdp-2026-07-16.md Phase 1 —
   *  this type previously omitted every column added by migrations 085/089,
   *  even though the backend has returned them since those shipped. */
  sku?: string | null
  /** Product-editor rebuild (2026-07-22) — was missing entirely; the
   *  backend has always read/written these columns (products.routes.ts). */
  barcode?: string | null
  cover_image?: string | null
  images?: string[]
  /** Optional single product video (CDN URL), parallel to cover_image —
   *  not part of the images[] gallery array (migration
   *  20260722190000_products_video_url.sql). */
  video_url?: string | null
  requires_booking?: boolean
  weight_grams?: number | null
  length_cm?: number | null
  width_cm?: number | null
  height_cm?: number | null
  biteship_category?: string
  /** Present on the CMS single-product GET (`variants:product_variants(*)`) —
   *  absent from list responses. Used by VariantsCard to hydrate the matrix. */
  variants?: Array<{
    id: string
    sku: string | null
    barcode?: string | null
    name: string
    price: number | null
    compare_at_price: number | null
    options: Record<string, string>
    is_default: boolean
    status: string
    /** Available stock for this variant; only on the CMS list response. */
    stock_total?: number | null
  }>
  /** Present on the CMS single-product GET (`media:product_media(*)`). */
  media?: Array<{ id: string; variant_id: string | null; url: string; alt_text: string | null; sort_order: number }>
  /** Present on the CMS single-product GET (`inventory:product_inventory(*)`). */
  inventory?: Array<{ variant_id: string | null; quantity: number; reserved: number; track_stock: boolean }>
  created_at: string
  updated_at: string
  translations: ProductTranslation[]
}

export interface ProductCreateRequest {
  site_id?: string
  slug: string
  // 2026-07-22 bug fix: `products` has no `name` column at all (only
  // product_translations.name/title, sent via `translation` below) — this
  // required `name` field was itself the source of a real production bug:
  // ProductWizardPage.tsx dutifully satisfied this type by sending a
  // top-level `name`, which the backend then spread straight into the
  // Supabase insert, and PostgREST rejected every product Add/Edit with
  // "Could not find the 'name' column of 'products' in the schema cache."
  // Removed to match the real DB shape instead of patching the caller to
  // silence a type that was wrong in the first place.
  product_type: ProductType
  sku?: string | null
  barcode?: string | null
  price?: number
  compare_at_price?: number
  cost_price?: number | null
  currency?: string
  is_featured?: boolean
  cover_image?: string | null
  images?: string[]
  video_url?: string | null
  tags?: string[]
  extra?: ProductExtra
  sort_order?: number
  status?: ContentStatus
  category_id?: string | null
  brand_id?: string | null
  is_digital?: boolean
  digital_file_url?: string | null
  requires_booking?: boolean
  weight_grams?: number | null
  length_cm?: number | null
  width_cm?: number | null
  height_cm?: number | null
  biteship_category?: string
  translation?: { locale: string; name?: string; title?: string; description?: string; excerpt?: string; body?: unknown }
}

export interface ProductUpdateRequest extends Partial<ProductCreateRequest> {}

// ── Collection ────────────────────────────────────────────────────────────

export interface Collection {
  id: string
  site_id: string
  slug: string
  name?: string
  collection_type?: string
  is_featured?: boolean
  cover_image?: string | null
  images?: unknown[]
  island?: string | null
  region?: string | null
  province?: string | null
  country?: string | null
  lat?: number | null
  lng?: number | null
  /** DB column: item_count (NOT product_count) */
  item_count: number
  tags?: string[]
  extra?: Record<string, unknown>
  sort_order?: number
  status: ContentStatus
  created_at: string
  updated_at: string
  deleted_at?: string | null
  translations: Translation[]
  /**
   * 2026-08-27 (collections-audit-2026-08-27.md Phase C): backend's
   * GET /collections/:id has always embedded this
   * (`items:collection_items(id, item_id, item_type, sort_order)`) — the
   * type just never declared it, so nothing in the CMS could read it.
   * Only present on the single-collection GET, not the list endpoint.
   */
  items?: CollectionItem[]
}

/** A row from the collection_items pivot table, as embedded on Collection.items. */
export interface CollectionItem {
  /** collection_items.id — pass this (not item_id) to collectionsService.removeItem(). */
  id: string
  item_id: string
  item_type: string
  sort_order: number
}

export interface CollectionCreateRequest {
  site_id?: string
  slug: string
  name: string
  status?: ContentStatus
  translation?: { locale: string; title: string; description?: string }
}

export interface CollectionUpdateRequest extends Partial<CollectionCreateRequest> {}

// ── Review ────────────────────────────────────────────────────────────────

export type ReviewStatus = 'pending' | 'approved' | 'rejected'

export interface Review {
  id: string
  site_id: string
  author_name: string
  author_avatar?: string | null
  rating: number
  reviewable_type: string | null
  status: ReviewStatus
  body: string | null
  /** 2026-09-09 (user-requested Reviews section): "show in section" flag —
   *  the public Reviews section (all 3 templates) pulls only is_featured
   *  reviews, capped at 6 (see SECTION_REVIEWS in @litostudio/section-schema
   *  and apps/website/composables/useSiteReviews.ts). Independent of
   *  `status` — a review must still be approved to be public at all;
   *  is_featured only curates which approved reviews surface in the block. */
  is_featured: boolean
  created_at: string
  updated_at: string
  /** True only for reviews sent from a delivered order. */
  is_verified?: boolean
  admin_reply?: string | null
}

export interface ReviewUpdateRequest {
  admin_reply?: string
  status?: ReviewStatus
  body?: string
  is_featured?: boolean
}

// ── FAQ ───────────────────────────────────────────────────────────────────

export interface FaqCategory {
  id: string
  site_id: string
  slug: string
  name: string
  sort_order: number
  created_at: string
  updated_at: string
}

export interface FaqCategoryCreateRequest {
  site_id: string
  name: string
  slug?: string
  sort_order?: number
}

export interface FaqCategoryUpdateRequest {
  name?: string
  slug?: string
  sort_order?: number
}

// The `faqs` table has its own status set — draft/active/inactive/archived/
// suspended (see migrations/010_missing_tables.sql) — not the generic
// ContentStatus (published/draft/scheduled/archived) used elsewhere in this
// file. Declaring Faq.status as ContentStatus was a type mismatch that
// happened to compile as long as nothing compared it against a literal;
// caught (2026-09-09) wiring up the FAQ list's enable/disable switch, which
// does exactly that ('active' vs 'inactive').
export type FaqStatus = 'draft' | 'active' | 'inactive' | 'archived' | 'suspended'

export interface Faq {
  id: string
  site_id: string
  // NOTE: the real `faqs` table has no `slug` column (confirmed against the
  // live schema) — do not send or expect one. An earlier version of this
  // type declared a fictional required `slug` field that the backend never
  // read or returned.
  sort_order: number
  status: FaqStatus
  category_id: string | null
  // Present when the backend joins faq_categories(name, slug) — absent on
  // rows fetched without that join (e.g. right after a bulk operation).
  faq_categories?: { name: string; slug: string } | null
  tags: string[]
  related_ids: string[]
  is_featured: boolean
  created_at: string
  updated_at: string
  // NOTE: the backend returns this relation as `faq_translations` (the real
  // Postgres/PostgREST relation name), not `translations` — a prior version
  // of this type and FaqsPageView.tsx read `.translations`, which the API
  // never actually sends, so every FAQ row rendered blank question/answer
  // text in the CMS list.
  faq_translations: Array<{ locale: string; question: string; answer: string }>
}

export interface FaqCreateRequest {
  site_id?: string
  sort_order?: number
  status?: FaqStatus
  category_id?: string | null
  tags?: string[]
  related_ids?: string[]
  is_featured?: boolean
  translations: Array<{ locale: string; question: string; answer: string }>
}

export interface FaqUpdateRequest extends Partial<Omit<FaqCreateRequest, 'translations'>> {
  translations?: Array<{ locale: string; question?: string; answer?: string }>
}

// ── Team Member (2026-08-11 — Our Team module) ──────────────────────────────
// Bespoke table (team_members + team_member_translations), same shape as
// Faq above — see apps/backend/src/modules/team-members/interface/
// team-members.routes.ts (mirrors faqs.routes.ts exactly).

export interface TeamMember {
  id: string
  site_id: string
  slug: string | null
  photo: string | null
  department: string | null
  email: string | null
  social_links: Record<string, string>
  is_featured: boolean
  sort_order: number
  status: ContentStatus
  created_at: string
  updated_at: string
  // Backend returns this relation as `team_member_translations` — matches
  // the real Postgres/PostgREST relation name (same convention as
  // Faq.faq_translations above).
  team_member_translations?: Array<{ locale: string; name: string; role: string; bio: string | null }>
}

export interface TeamMemberCreateRequest {
  site_id?: string
  slug?: string
  photo?: string
  department?: string
  email?: string
  social_links?: Record<string, string>
  is_featured?: boolean
  sort_order?: number
  status?: ContentStatus
  translations: Array<{ locale: string; name: string; role: string; bio?: string }>
}

export interface TeamMemberUpdateRequest extends Partial<Omit<TeamMemberCreateRequest, 'translations'>> {
  translations?: Array<{ locale: string; name?: string; role?: string; bio?: string }>
}

// ── Job Posting (2026-08-11 — Careers module) ───────────────────────────────
// Bespoke table (job_postings + job_posting_translations) — see
// apps/backend/src/modules/careers/interface/careers.routes.ts.

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'internship' | 'temporary'
export type ApplicationType = 'internal' | 'external'

export interface JobPosting {
  id: string
  site_id: string
  slug: string | null
  department: string | null
  location: string | null
  employment_type: EmploymentType
  is_remote: boolean
  salary_min: number | null
  salary_max: number | null
  salary_currency: string
  application_type: ApplicationType
  external_apply_url: string | null
  is_featured: boolean
  sort_order: number
  status: ContentStatus
  closes_at: string | null
  created_at: string
  updated_at: string
  job_posting_translations?: Array<{ locale: string; title: string; description: string | null; requirements: string | null; benefits: string | null }>
}

export interface JobPostingCreateRequest {
  site_id?: string
  slug?: string
  department?: string
  location?: string
  employment_type?: EmploymentType
  is_remote?: boolean
  salary_min?: number | null
  salary_max?: number | null
  salary_currency?: string
  application_type?: ApplicationType
  external_apply_url?: string | null
  is_featured?: boolean
  sort_order?: number
  status?: ContentStatus
  closes_at?: string | null
  translations: Array<{ locale: string; title: string; description?: string; requirements?: string; benefits?: string }>
}

export interface JobPostingUpdateRequest extends Partial<Omit<JobPostingCreateRequest, 'translations'>> {
  translations?: Array<{ locale: string; title?: string; description?: string; requirements?: string; benefits?: string }>
}

// ── Service ───────────────────────────────────────────────────────────────

export interface Service {
  id: string
  site_id: string
  slug: string
  category: string | null
  cover_image: string | null
  price: number | null
  currency: string | null
  duration: string | null
  sort_order: number
  is_featured: boolean
  status: ContentStatus
  published_at: string | null
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface ServiceCreateRequest {
  site_id?: string
  slug: string
  category?: string
  cover_image?: string
  price?: number
  currency?: string
  duration?: string
  sort_order?: number
  is_featured?: boolean
  status?: ContentStatus
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface ServiceUpdateRequest extends Partial<ServiceCreateRequest> {}

// ── Testimonial ───────────────────────────────────────────────────────────

export interface Testimonial {
  id: string
  site_id: string
  slug: string
  author_name: string
  author_title: string | null
  author_company: string | null
  author_avatar: string | null
  service_type: string | null
  body: string | null
  rating: number | null
  sort_order: number
  is_featured: boolean
  status: ContentStatus
  created_at: string
  updated_at: string
  translations: Translation[]
}

export interface TestimonialCreateRequest {
  site_id?: string
  feedback_type: 'testimonial'
  author_name: string
  author_title: string
  author_company: string
  body: string
  rating: number
  sort_order: number
  is_featured: boolean
  status: ContentStatus
}

export interface TestimonialUpdateRequest extends Partial<TestimonialCreateRequest> {}

// ── Feedback (unified reviews + testimonials) ─────────────────────────────

export type FeedbackType   = 'review' | 'testimonial'
export type FeedbackStatus = 'draft' | 'active' | 'inactive' | 'archived' | 'pending' | 'approved' | 'rejected' | 'suspended'

export interface FeedbackTranslation {
  locale: string
  title:  string | null
  body:   string | null
}

export interface Feedback {
  id:               string
  site_id:          string
  feedback_type:    FeedbackType
  entity_type:      string | null
  entity_id:        string | null
  author_name:      string
  author_email:     string | null
  author_title:     string | null
  author_company:   string | null
  author_location:  string | null
  author_avatar:    string | null
  rating:           number
  body:             string | null
  service_type:     string | null
  project_type:     string | null
  is_featured:      boolean
  is_verified:      boolean
  sort_order:       number
  status:           FeedbackStatus
  submitted_at:     string
  created_at:       string
  updated_at:       string
  deleted_at:       string | null
  translations:     FeedbackTranslation[]
}

export interface FeedbackCreateRequest {
  site_id:         string
  feedback_type?:  FeedbackType
  author_name:     string
  author_email?:   string
  author_title?:   string
  author_company?: string
  author_location?: string
  author_avatar?:  string
  rating?:         number
  body?:           string
  service_type?:   string
  project_type?:   string
  is_featured?:    boolean
  sort_order?:     number
  status?:         FeedbackStatus
  entity_type?:    string
  entity_id?:      string
}

export interface FeedbackUpdateRequest extends Partial<FeedbackCreateRequest> {}

// ── Pricing Package ───────────────────────────────────────────────────────

export interface PricingPackage {
  id: string
  site_id: string
  slug: string
  service_id: string | null
  price: number | null
  price_max: number | null
  currency: string | null
  billing_period: string | null
  sort_order: number
  is_featured: boolean
  is_popular: boolean
  status: ContentStatus
  created_at: string
  updated_at: string
  translations: PricingTranslation[]
}

export interface PricingTranslation {
  locale: string
  title: string
  description: string | null
  badge: string | null
  cta_label: string | null
  features: string[]
}

export interface PricingCreateRequest {
  site_id?: string
  price: number | null
  price_max: number | null
  currency: string
  billing_period: string | null
  sort_order: number
  is_featured: boolean
  is_popular: boolean
  status: ContentStatus
  translation: PricingTranslation
}

export interface PricingUpdateRequest extends Partial<PricingCreateRequest> {}

// ── Hero Slide ────────────────────────────────────────────────────────────

// Hero slides use a different status set than the generic ContentStatus
export type HeroStatus = 'draft' | 'active' | 'inactive' | 'archived' | 'suspended'

// Translation shape as stored in content_translations.
// 'description' from the old hero_slide_translations is now 'excerpt'.
// 'cta_label' and 'category' live in the extra JSONB column.
export interface HeroSlideTranslation {
  locale: string
  title: string | null
  subtitle: string | null
  /** Maps to content_translations.excerpt */
  excerpt: string | null
  meta_title?: string | null
  meta_description?: string | null
  extra?: {
    cta_label?: string | null
    category?: string | null
    [key: string]: unknown
  }
}

// HeroSlide now maps to the unified content_items table.
// image_url  → cover_image
// href       → extra.href
// story_id   → extra.story_id
export interface HeroSlide {
  id: string
  site_id: string
  content_type: 'hero'
  slug: string
  /** Hero image URL — stored as cover_image in content_items */
  cover_image: string
  location: string | null
  region: string | null
  sort_order: number
  status: HeroStatus
  created_at: string
  updated_at: string
  extra: {
    href?: string | null
    story_id?: string | null
    [key: string]: unknown
  }
  translations: HeroSlideTranslation[]
}

export interface HeroSlideCreateRequest {
  site_id: string
  /** Must be unique per site — generate as 'hero-{sort_order}-{timestamp}' */
  slug: string
  cover_image: string
  location?: string
  region?: string
  sort_order?: number
  status?: HeroStatus
  extra?: {
    href?: string
    [key: string]: unknown
  }
}

export interface HeroSlideUpdateRequest {
  cover_image?: string
  location?: string
  region?: string
  sort_order?: number
  status?: HeroStatus
  extra?: {
    href?: string
    [key: string]: unknown
  }
}

// ── Comment ───────────────────────────────────────────────────────────────

export type CommentStatus = 'pending' | 'approved' | 'rejected' | 'spam'

export interface Comment {
  id: string
  site_id: string
  entity_type: string
  entity_id: string
  parent_id: string | null
  author_name: string
  author_email: string | null
  author_avatar: string | null
  body: string
  reply_count: number
  status: CommentStatus
  created_at: string
  updated_at: string
}

export interface CommentUpdateRequest {
  status?: CommentStatus
  body?: string
}

// ── Category / Tag ────────────────────────────────────────────────────────

export interface Category {
  id: string
  site_id: string
  name: string
  slug: string
  description: string | null
  color: string | null
  icon: string | null
  parent_id: string | null
  sort_order: number
  status: ContentStatus
}

export interface Tag {
  id: string
  site_id: string
  name: string
  slug: string
  color: string | null
  status: ContentStatus
}

// ── Translation helpers ────────────────────────────────────────────────────

/** Get the first translation's title, falling back to slug */
export function getTitle(item: { translations?: { title?: string }[] | null; slug?: string }): string {
  return item.translations?.[0]?.title ?? item.slug ?? '—'
}

/** Get the first translation's excerpt */
export function getExcerpt(item: { translations?: { excerpt?: string }[] | null }): string | undefined {
  return item.translations?.[0]?.excerpt
}

/** Get Destination display name from translations */
export function getDestName(item: { translations?: (Translation & { name?: string })[] | null; slug?: string }): string {
  return item.translations?.[0]?.name ?? item.translations?.[0]?.title ?? item.slug ?? '—'
}

// ── Campaign ──────────────────────────────────────────────────────────────────

export interface Campaign {
  id: string
  site_id: string
  slug: string
  /**
   * Flattened from the matched campaign_translations row by the backend's
   * applyLocale() (contentRepository.ts) on every CMS/public GET — same
   * "translation content flattened onto the row" convention as
   * Collection.name above, but named `title` because campaign_translations
   * uses that column name (not `name`). Only present on read responses;
   * write requests still nest it under `translation.title` (see
   * CampaignCreateRequest below).
   */
  title?: string
  cover_image: string | null
  start_date: string | null
  end_date: string | null
  cta_label: string | null
  cta_url: string | null
  is_featured: boolean
  status: ContentStatus
  sort_order: number
  created_at: string
  updated_at: string
  translations: Translation[]
  // Real DB column (migrations/029_campaigns.sql / .../051_campaigns_
  // scheduling.sql) already read by the public website (coupon_code,
  // discount_text, terms, and now promo_strip — see WEB-007/CMS-012) but
  // never declared here before, so the editor form had no typed way to
  // read or write it. `createContentModule`'s generic POST/PATCH handlers
  // pass this straight through to the `campaigns` table — no backend
  // change needed to persist it.
  extra?: Record<string, unknown> | null
  /**
   * CMS-FORM-STANDARDIZATION-2026-09-08: linked products/services
   * (campaign_items pivot table), embedded by the backend's
   * ContentModuleConfig.embed on GET /campaigns/:id — same shape and same
   * "only present on the single-campaign GET, not the list endpoint"
   * caveat as Collection.items above.
   */
  items?: CampaignItem[]
}

/** A row from the campaign_items pivot table, as embedded on Campaign.items. */
export interface CampaignItem {
  /** campaign_items.id — pass this (not item_id) to campaignsService.removeItem(). */
  id: string
  item_id: string
  item_type: string
  sort_order: number
}

export interface CampaignCreateRequest {
  site_id?: string
  slug: string
  cover_image?: string
  start_date?: string
  end_date?: string
  cta_label?: string
  cta_url?: string
  is_featured?: boolean
  status?: ContentStatus
  sort_order?: number
  extra?: Record<string, unknown>
  translation: { locale: string; title: string; excerpt?: string; body?: unknown }
}

export interface CampaignUpdateRequest extends Partial<CampaignCreateRequest> {}

// ── SEO Metadata ─────────────────────────────────────────────────────────────

export interface SeoMetadata {
  id?: string
  site_id?: string
  page_type?: string
  locale?: string
  entity_id?: string | null
  title?: string
  description?: string
  og_title?: string
  og_description?: string
  og_image?: string
  og_url?: string
  og_type?: string
  canonical?: string
  robots?: string
  keywords?: string
  twitter_card?: string
  twitter_site?: string
  twitter_title?: string
  twitter_description?: string
  twitter_image?: string
  schema_markup?: Record<string, unknown>
  noindex?: boolean
  nofollow?: boolean
}

export interface SeoSaveRequest extends Omit<SeoMetadata, 'id' | 'site_id' | 'entity_id'> {
  page_type?: string
  locale?: string
}

// ── Promotions (coupon/campaign/promo discount engine) ─────────────────────
// Mirrors PROMOTION_SELECT in apps/backend/src/modules/promotions/promotions.routes.ts
// exactly — column list is verified against that file, not assumed.

export type PromotionType = 'coupon' | 'campaign' | 'promo'
export type PromotionDiscountType = 'percentage' | 'fixed_amount'
export type PromotionAppliesTo = 'all' | 'specific_products' | 'specific_collections'
export type PromotionStatus = 'draft' | 'active' | 'paused' | 'expired' | 'archived'

export interface PromotionScope {
  id: string
  product_id: string | null
  collection_id: string | null
}

export interface Promotion {
  id: string
  org_id: string
  /** NULL = org-wide, applies to every site under org_id (2026-07-15,
   * Workstream E of dev-spec-promo-tier1-display-multisite-mfa-2026-07-15.md). */
  site_id: string | null
  type: PromotionType
  code: string | null
  name: string
  description?: string | null
  discount_type: PromotionDiscountType
  discount_value: number
  max_discount_amount: number | null
  min_order_amount: number
  /** Minimum distinct products (not total quantity) in cart to qualify. */
  min_distinct_products: number
  usage_limit_total: number | null
  usage_limit_per_customer: number | null
  usage_count: number
  applies_to: PromotionAppliesTo
  status: PromotionStatus
  stackable: boolean
  starts_at: string | null
  ends_at: string | null
  metadata?: Record<string, unknown>
  created_at: string
  updated_at: string
  /** Joined promotion_scopes rows — present on both GET /:id and the CMS
   *  list endpoint (2026-07-22, product-page promo linkage). */
  scopes?: PromotionScope[]
  /** Satisfies EnterpriseDataTable's `T extends Record<string, unknown>`
   * generic constraint (same reasoning as SAOrder in cms-superadmin's
   * api.types.ts). */
  [key: string]: unknown
}

export interface PromotionCreateRequest {
  /** Omit or send null for an org-wide promotion (Workstream E). */
  site_id?: string | null
  type: PromotionType
  code?: string
  name: string
  description?: string
  discount_type: PromotionDiscountType
  discount_value: number
  max_discount_amount?: number
  min_order_amount?: number
  min_distinct_products?: number
  usage_limit_total?: number
  usage_limit_per_customer?: number
  applies_to?: PromotionAppliesTo
  status?: PromotionStatus
  stackable?: boolean
  starts_at?: string
  ends_at?: string
}

export interface PromotionUpdateRequest extends Partial<PromotionCreateRequest> {}
