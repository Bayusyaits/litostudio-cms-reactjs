/**
 * SimpleContentEditorPage — Editor A (Shopify-style simple content editor).
 *
 * Handles 8 content modules:
 *   stories, journal, gallery, services, destinations, products, collections, campaigns
 *
 * Routes:
 *   /:module/new        → CREATE mode  (POST entity → navigate to /:module/:id/edit)
 *   /:module/:id/edit   → EDIT mode    (load entity, PUT translation + PATCH entity)
 *
 * Special cases:
 *   - destinations: upsertTranslation sends { name, description } not { title, excerpt }
 *   - products:     entity.name = title (required on entity); product_type required
 *   - collections:  entity.name = title (required on entity)
 *   - gallery, destinations: island/province/country/lat/lng/photographer/
 *     shoot_date/shots are NOT real content_items columns (only category/
 *     location/region/tags/cover_image are first-class — see DB.sql). They
 *     must be nested under a single `extra` JSONB field on create/update, or
 *     Supabase/PostgREST rejects the request with a "column does not exist"
 *     error. This was a real bug for destinations (island/lat/lng were being
 *     sent top-level) — fixed here alongside adding gallery + shots support.
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useLocation, useNavigate, Navigate, Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import {
  storiesService,
  journalService,
  blogService,
  portfolioService,
  newsService,
  articleService,
  galleryService,
  servicesService,
  destinationsService,
  brandsService,
  productsService,
  collectionsService,
  campaignsService,
} from '@/services/content.service'
import { OfferingPanel } from '@/modules/offerings/OfferingPanel'
// Category picker for products — reuses the (fixed) Categories CMS module's
// own service rather than adding a second category client. See
// taxonomy.service.ts's file-header comment for why this was broken before.
import { categoryService, tagService, type Category } from '@/services/taxonomy.service'
import { useWebsiteStore, Combobox, useUnsavedChangesGuard } from '@litostudio/ui-cms'
import { formatRelative }                    from '@/lib/utils'

import { ContentEditorLayout }                   from '@/components/organisms/ContentEditorLayout'
import { AiDraftPanel } from '@/components/organisms/AiDraftPanel'
import { draftMediaStore, RichTextEditor, encodeBody, decodeBody, ImageUploader, FIELD_LIMITS, DashboardSkeleton, FormField, TextAreaField, Select, isPublishedStatus } from '@litostudio/ui-cms'
import { SeoCard }                                from '@/components/molecules/SeoCard'
import { PublishCard }                            from '@/components/molecules/PublishCard'
import { TagInput }                               from '@/components/molecules/TagInput'
import { CategoryInput }                          from '@/components/molecules/CategoryInput'
import { LocationInput } from '@/components/molecules/LocationInput'
import { VariantsCard }                           from '@/components/molecules/VariantsCard'
import { CollectionItemsPanel }                   from '@/components/molecules/CollectionItemsPanel'
import { CampaignItemsPanel }                     from '@/components/molecules/CampaignItemsPanel'
import { CollectionMultiSelect }                  from '@/modules/products/wizard/components/CollectionMultiSelect'
import { LocaleSwitcher }                         from '@/components/molecules/LocaleSwitcher'
import { Switch }                                 from '@/components/atoms/Switch'
import { useOrgLocales }                          from '@/hooks/useOrgLocales'

import type { ContentStatus } from '@litostudio/ui-cms'
import type {
  Story, JournalPost, BlogPost, PortfolioItem, NewsPost, ArticlePost, GalleryItem, Service, Destination, Brand, Product, Collection, Campaign,
  ProductType, ProductCategory, ProductExtra,
} from '@/types/content.types'
import { getTitle } from '@/types/content.types'


// ── Deferred-upload helpers ──────────────────────────────────────────────────
// ImageUploader keeps a picked file local (blob: URL). It is uploaded to the
// CDN — and registered in the media table — only on an explicit Save/Publish.
function hasBlobDeep(value: unknown): boolean {
  if (typeof value === 'string') return value.startsWith('blob:')
  if (Array.isArray(value)) return value.some(hasBlobDeep)
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.values(value as Record<string, unknown>).some(hasBlobDeep)
  }
  return false
}

async function resolveBlobDeep(value: unknown): Promise<unknown> {
  if (!hasBlobDeep(value)) return value // same reference → callers can skip state updates
  if (typeof value === 'string') return draftMediaStore.resolveUrl(value)
  if (Array.isArray(value)) return Promise.all(value.map(resolveBlobDeep))
  const entries = await Promise.all(
    Object.entries(value as Record<string, unknown>).map(async ([k, v]) => [k, await resolveBlobDeep(v)] as const),
  )
  return Object.fromEntries(entries)
}

// ── Types ──────────────────────────────────────────────────────────────────

type SimpleModule =
  | 'stories' | 'journal' | 'blog' | 'portfolio' | 'news' | 'articles' | 'gallery' | 'services' | 'destinations' | 'brands'
  | 'products' | 'collections' | 'campaigns'

type AnyEntity = Story | JournalPost | BlogPost | PortfolioItem | NewsPost | ArticlePost | GalleryItem | Service | Destination | Brand | Product | Collection | Campaign

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyService = any

// 2026-08-11 (Phase 6 — CMS editor locale gap): this used to be a hardcoded
// `const LOCALE = 'id'` — every one of the 12 modules below always read and
// wrote the 'id' translation row regardless of the org's real primary
// locale, with no UI to view/create any other locale at all (confirmed via
// full read of this file — task #84 audit). Replaced by a `locale` piece of
// state on the component itself (defaults to the org's primary locale via
// useOrgLocales(), switchable in EDIT mode via <LocaleSwitcher>) that gets
// threaded through getEntityTranslation/buildCreatePayload/upsertTranslation
// below instead of this constant. Kept as the hardcoded fallback default
// only (see the component's `useState('id')` below) — matches every
// existing org's actual default locale today, so this is a no-op for
// current data and only changes behavior for a new 'en'-primary org or an
// org that has activated a 2nd language.

const MODULE_CONFIG: Record<SimpleModule, { label: string; service: AnyService }> = {
  stories:      { label: 'Story',        service: storiesService      },
  journal:      { label: 'Journal Post', service: journalService      },
  // 2026-08-10 (user-requested independence split): Blog and Portfolio are
  // now independent content_items types (see content.service.ts) — added
  // here so SimpleContentEditorPage's pathname-based module detection
  // (`pathname.startsWith('/${k}/')` below) resolves /blog/* and
  // /portfolio/* to their own service, exactly like journal.
  blog:         { label: 'Blog Post',    service: blogService         },
  portfolio:    { label: 'Portfolio Item', service: portfolioService  },
  // 2026-08-10 (user-requested independence split, follow-up to Blog/
  // Portfolio): News and Article are now independent content_items types
  // (see content.service.ts) — added here so SimpleContentEditorPage's
  // pathname-based module detection (`pathname.startsWith('/${k}/')` below)
  // resolves /news/* and /articles/* to their own service, exactly like
  // blog/portfolio. News' route is singular ('/news', matching the existing
  // website route it inherited from its former Journal alias); Article's is
  // plural ('/articles', matching Products/Collections/Destinations/
  // Services' plural convention — 'Article' doesn't read as a natural mass
  // noun the way 'Blog'/'Portfolio' do).
  news:         { label: 'News Item',    service: newsService         },
  articles:     { label: 'Article',      service: articleService      },
  gallery:      { label: 'Gallery Item', service: galleryService      },
  services:     { label: 'Service',      service: servicesService     },
  destinations: { label: 'Destination',  service: destinationsService },
  brands:       { label: 'Brand',        service: brandsService       },
  products:     { label: 'Product',      service: productsService     },
  collections:  { label: 'Collection',   service: collectionsService  },
  campaigns:    { label: 'Campaign',     service: campaignsService    },
}

/** A single frame in a gallery item's or destination's shot album. */
interface ShotEntry { url: string; title?: string; sub?: string }
// WEB-007/CMS-012: campaigns.extra.promo_strip — 3-stat strip on the Fashion
// Promo/Campaign detail page (reference Fashion Promo.html's .promo-strip).
interface PromoStripItem { value: string; label: string }

// 'product' (migration 085) is what makes a brand selectable in the product
// editor's Brand picker. 'partners' and 'architects' render together under one
// "Partners" footer section (useSiteFooter.ts's FOOTER_BRAND_GROUPS).
const BRAND_CATEGORY_SUGGESTIONS = ['payment', 'courier', 'product', 'partners', 'architects']

// ── Pure helpers ───────────────────────────────────────────────────────────

/** What the AI sees of the current body: text only, short. */
const stripForAi = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600)

function slugify(str: string): string {
  return str.toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 100)
}

/**
 * Volumetric ("dimensional") weight estimate, used as a fallback when a
 * physical product has no real scale weight entered. Divisor 6000
 * (cm³ per kg) is the standard used by Indonesian domestic couriers
 * (JNE/JNT/SiCepat etc.) and matches Shopee's own dimensional-weight
 * calculator — confirmed with the user (2026-07-17 shipping-fields audit)
 * rather than assumed. weight_grams = (L×W×H in cm) / 6000 × 1000 = /6.
 * Rounded UP (Math.ceil) — couriers round dimensional weight up, never down.
 */
function computeVolumetricWeightGrams(lengthCm: number, widthCm: number, heightCm: number): number {
  return Math.ceil((lengthCm * widthCm * heightCm) / 6)
}

/** Resolves the weight_grams to actually save for a product: explicit
 * user-entered weight wins; otherwise falls back to the volumetric
 * estimate from dimensions (if all three are present); otherwise null
 * (digital products don't need one; assertPublishReady on the backend
 * still blocks publish for a physical product with neither). */
function resolveProductWeightGrams(extras: Record<string, unknown>): number | null {
  const explicit = extras.weightGrams ? Number(extras.weightGrams) : null
  if (explicit != null && !Number.isNaN(explicit) && explicit > 0) return explicit

  const l = extras.lengthCm ? Number(extras.lengthCm) : null
  const w = extras.widthCm  ? Number(extras.widthCm)  : null
  const h = extras.heightCm ? Number(extras.heightCm) : null
  if (l && w && h) return computeVolumetricWeightGrams(l, w, h)

  return null
}

function getCoverImage(e: AnyEntity): string {
  return (e as { cover_image?: string | null }).cover_image ?? ''
}

function getEntitySlug(e: AnyEntity): string {
  return (e as { slug?: string }).slug ?? ''
}

function getEntityTranslation(e: AnyEntity, module: SimpleModule, locale: string) {
  const translations = ((e as unknown as Record<string, unknown>).translations as Record<string, unknown>[] | undefined) ?? []
  // 2026-08-11 (Phase 6): no longer falls back to translations[0] when the
  // selected locale has no row — with only one locale ('id') that fallback
  // was always correct by construction; with multiple locales it would
  // silently show another language's title/body under the selected
  // locale's tab, which is worse than an empty "not yet translated" form.
  const t = translations.find((tr) => tr.locale === locale)
  if (!t) return null
  // products, collections, and services (stored in products table, via
  // product_translations which has a real `name` column) use `name`.
  // Everything else — including destinations — is stored in the unified
  // content_translations table (title/excerpt columns only; that table has
  // NO name/description columns, unlike the old dedicated
  // destination_translations table this used to special-case for).
  const isNameBased = module === 'products' || module === 'collections' || module === 'services'
  return {
    displayTitle:     isNameBased ? ((t.name as string) ?? '') : ((t.title as string) ?? ''),
    displayExcerpt:   (t.excerpt as string) ?? '',
    body:             t.body,
    meta_title:       (t.meta_title       as string) ?? '',
    meta_description: (t.meta_description as string) ?? '',
  }
}

function getModuleExtras(e: AnyEntity, module: SimpleModule): Record<string, unknown> {
  switch (module) {
    case 'stories': {
      const s = e as Story
      return { category: s.category ?? '', location: s.location ?? '', region: s.region ?? '', isFeatured: s.is_featured ?? false }
    }
    case 'journal': {
      const j = e as JournalPost
      return { category: j.category ?? '', isFeatured: j.is_featured ?? false }
    }
    case 'blog': {
      const b = e as BlogPost
      return { category: b.category ?? '', isFeatured: b.is_featured ?? false }
    }
    case 'portfolio': {
      const p = e as PortfolioItem
      // 2026-08-22 (bug audit) — clientName/projectDate/externalLink/shots
      // live in extra JSONB, same pattern as gallery's
      // photographer/shoot_date/shots above.
      const ext = ((p as unknown as { extra?: Record<string, unknown> }).extra) ?? {}
      return {
        category:     p.category ?? '',
        clientName:   (ext.client_name as string) ?? '',
        projectDate:  (ext.project_date as string) ?? '',
        externalLink: (ext.external_link as string) ?? '',
        shots:        (ext.shots as ShotEntry[]) ?? [],
        isFeatured:   p.is_featured ?? false,
      }
    }
    case 'news': {
      const n = e as NewsPost
      return { category: n.category ?? '', isFeatured: n.is_featured ?? false }
    }
    case 'articles': {
      const a = e as ArticlePost
      return { category: a.category ?? '', isFeatured: a.is_featured ?? false }
    }
    case 'gallery': {
      const g = e as GalleryItem
      // aspect_ratio/photographer/shoot_date/shots live in extra JSONB —
      // location/region/tags are real content_items columns.
      const ext = (g.extra ?? {}) as Record<string, unknown>
      return {
        category:     g.category ?? '',
        location:     g.location ?? '',
        region:       g.region ?? '',
        aspectRatio:  (ext.aspect_ratio as string) ?? '',
        photographer: (ext.photographer as string) ?? '',
        shootDate:    (ext.shoot_date as string) ?? '',
        shots:        (ext.shots as ShotEntry[]) ?? [],
        isFeatured:   g.is_featured ?? false,
      }
    }
    case 'services': {
      const sv = e as Service
      // category + duration are stored in extra JSONB (products table has no dedicated columns)
      const ext = ((sv as unknown as { extra?: Record<string, unknown> }).extra) ?? {}
      return {
        category:   (ext.category ?? sv.category  ?? '') as string,
        price:      String(sv.price ?? ''),
        currency:   (sv.currency ?? 'IDR') as string,
        duration:   (ext.duration ?? sv.duration  ?? '') as string,
        isFeatured: sv.is_featured ?? false,
      }
    }
    case 'destinations': {
      const d = e as Destination
      // island/province/country/lat/lng/shots are NOT real content_items
      // columns — they live in extra JSONB (see file header comment).
      // `d.island` etc. are read defensively as a fallback only in case
      // older data was ever written with them top-level; extra is authoritative.
      const ext = (d.extra ?? {}) as Record<string, unknown>
      return {
        island:     (ext.island as string)   ?? d.island   ?? '',
        region:     d.region ?? '',
        province:   (ext.province as string) ?? d.province ?? '',
        country:    (ext.country as string)  ?? d.country  ?? '',
        lat:        (ext.lat as number)      ?? d.lat      ?? '',
        lng:        (ext.lng as number)      ?? d.lng      ?? '',
        shots:      (ext.shots as ShotEntry[]) ?? [],
        isFeatured: d.is_featured ?? false,
      }
    }
    case 'brands': {
      const b = e as Brand
      const ext = (b.extra ?? {}) as Record<string, unknown>
      return {
        category:   b.category ?? '',
        linkUrl:    (ext.link_url as string) ?? '',
        isFeatured: b.is_featured ?? false,
      }
    }
    case 'products': {
      const p = e as Product
      const ext = p.extra ?? {}
      return {
        productType: p.product_type ?? 'product',
        price:       p.price ?? '',
        isFeatured:  p.is_featured ?? false,
        category:    ext.category   ?? '',
        // Legacy free-text brand name (pre-dates the brandId picker below).
        // No longer editable in the UI, but still round-tripped so an
        // existing product's extra.brand text isn't silently wiped the next
        // time someone edits and saves it (buildUpdatePatch rebuilds `extra`
        // from scratch from this `extras` bag on every save).
        brand:       ext.brand      ?? '',
        sizes:       ext.sizes      ?? [],
        gender:      ext.gender     ?? '',
        skin_type:   ext.skin_type  ?? '',
        volume:      ext.volume     ?? '',
        shade:       ext.shade      ?? '',
        color:       ext.color      ?? '',
        material:    ext.material   ?? '',
        // Real relational fields (products.category_id / products.brand_id,
        // migration 085) — NOT part of the `extra` JSONB, unlike everything
        // else in this case. Kept in the same `extras` state bag purely so
        // the existing setExtra()/renderModuleExtras() plumbing can be
        // reused; buildCreatePayload/buildUpdatePatch route these two keys
        // to top-level product columns instead of into `extra`.
        categoryId:  p.category_id  ?? null,
        brandId:     p.brand_id     ?? null,
        // Also real top-level columns (not `extra`), same reasoning as
        // category_id/brand_id above — is_digital gates checkout's
        // shipping-address step (Task #28), digital_file_url is what the
        // "paid" email links to for a digital product.
        isDigital:      p.is_digital ?? false,
        digitalFileUrl: p.digital_file_url ?? '',
        // Shipping attributes — real top-level columns (migration 089,
        // 2026-07-13 payment+shipping+catalog session). Required by the
        // Biteship Rates API for physical products; assertPublishReady()
        // on the backend already hard-blocks publishing a non-digital
        // product with weight_grams null — this editor previously had NO
        // input for any of these 5 fields, so publishing a physical
        // product was impossible via the CMS (2026-07-17 audit finding).
        weightGrams:      p.weight_grams != null ? String(p.weight_grams) : '',
        lengthCm:         p.length_cm    != null ? String(p.length_cm)    : '',
        widthCm:          p.width_cm     != null ? String(p.width_cm)     : '',
        heightCm:         p.height_cm    != null ? String(p.height_cm)    : '',
        biteshipCategory: p.biteship_category ?? 'others',
      }
    }
    case 'collections': {
      const col = e as Collection
      // 2026-08-27 (collections-audit-2026-08-27.md §3/§4 Phase C): this
      // used to return {} unconditionally — collection_type/is_featured
      // were real DB columns the CMS could read/write via the generic
      // create/update payload builders below, but nothing ever hydrated
      // them into the edit form, so an editor could never see or change a
      // collection's own type. DB default is 'collection' (product
      // collection) — the one type with a real storefront consumer.
      return { collectionType: col.collection_type ?? 'collection', isFeatured: col.is_featured ?? false }
    }
    case 'campaigns': {
      const c = e as Campaign
      const promoStrip = Array.isArray(c.extra?.promo_strip) ? (c.extra!.promo_strip as PromoStripItem[]) : []
      return { ctaLabel: c.cta_label ?? '', ctaUrl: c.cta_url ?? '', startDate: c.start_date ?? '', endDate: c.end_date ?? '', isFeatured: c.is_featured ?? false, promoStrip }
    }
  }
}

/**
 * Syncs a product's free-text tags[] (products.tags column, the array the
 * <TagInput> above actually edits) into the real, canonical `tags` table +
 * content_tags join (migration 011) so tags typed on a product actually
 * show up on the Tags page and are shared with the rest of the site's
 * taxonomy — same integration Category/Brand already had, Tags never did
 * (2026-07-17 audit finding). Find-or-create by case-insensitive name match
 * against the site's existing tags, then POST /tags/assign with
 * replace:true so the product's tag set exactly matches what's in the
 * TagInput (removed tags get unlinked too, not just added).
 *
 * Best-effort: failures here are logged, not thrown — a tag-sync hiccup
 * must never block the product save itself from succeeding, since the
 * product's own row (including the products.tags array, fixed separately
 * above) already saved successfully by the time this runs.
 */
async function syncProductTags(siteId: string, productId: string, tagNames: string[]): Promise<void> {
  try {
    const existing = (await tagService.getList(siteId)).data ?? []
    const byLowerName = new Map(existing.map((t) => [t.name.toLowerCase(), t]))

    const tagIds: string[] = []
    for (const name of tagNames) {
      const key = name.toLowerCase()
      let tag = byLowerName.get(key)
      if (!tag) {
        try {
          tag = await tagService.create({ site_id: siteId, name, slug: slugify(name) })
        } catch {
          // Likely a 409 slug clash from a concurrent save — re-fetch once
          // rather than failing the whole sync over a single tag.
          const refreshed = (await tagService.getList(siteId)).data ?? []
          tag = refreshed.find((t) => t.name.toLowerCase() === key)
        }
      }
      if (tag) tagIds.push(tag.id)
    }

    await tagService.assign({ tag_ids: tagIds, content_type: 'product', content_id: productId, replace: true })
  } catch (err) {
    console.error('[SimpleContentEditor] tag sync failed (non-fatal, product itself was saved)', err)
  }
}

function buildTranslationPayload(
  module: SimpleModule,
  title: string, excerpt: string, body: string,
  metaTitle: string, metaDesc: string,
): Record<string, unknown> {
  const common: Record<string, unknown> = {
    body:             encodeBody(body),
    meta_title:       metaTitle || undefined,
    meta_description: metaDesc  || undefined,
  }
  // products, services, collections → translation tables use `name` not `title`
  // (product_translations, collection_translations both have `name` column, no `title`)
  if (module === 'products' || module === 'services' || module === 'collections') {
    return { ...common, name: title, excerpt: excerpt || undefined }
  }
  // stories, journal, gallery, destinations, campaigns → all share the
  // unified content_translations table, which has `title`/`excerpt` only.
  // (destinations used to send `name`/`description` here — a leftover from
  // the old dedicated destination_translations table; content_translations
  // has no such columns, so that write silently 400'd. Fixed.)
  return { ...common, title, excerpt: excerpt || undefined }
}

function buildCreatePayload(
  module: SimpleModule,
  slug: string, title: string, excerpt: string, body: string,
  coverImage: string | null, tags: string[], status: ContentStatus,
  extras: Record<string, unknown>, siteId: string, locale: string,
): Record<string, unknown> {
  const base: Record<string, unknown> = { site_id: siteId, slug, cover_image: coverImage || undefined, status }
  switch (module) {
    case 'stories':
      return { ...base, category: extras.category || undefined, location: extras.location || undefined, region: extras.region || undefined, is_featured: extras.isFeatured ?? false, tags, translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) } }
    case 'journal':
      return { ...base, category: extras.category || undefined, is_featured: extras.isFeatured ?? false, translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) } }
    case 'blog':
      return { ...base, category: extras.category || undefined, is_featured: extras.isFeatured ?? false, translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) } }
    case 'portfolio': {
      // 2026-08-22 (bug audit) — case-study fields routed into extra JSONB,
      // same pattern as gallery's photographer/shoot_date/shots.
      const extra: Record<string, unknown> = {}
      if (extras.clientName)   extra.client_name   = extras.clientName
      if (extras.projectDate)  extra.project_date  = extras.projectDate
      if (extras.externalLink) extra.external_link = extras.externalLink
      if (Array.isArray(extras.shots) && (extras.shots as ShotEntry[]).length > 0) extra.shots = extras.shots
      return { ...base, category: extras.category || undefined, is_featured: extras.isFeatured ?? false, tags, extra, translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) } }
    }
    case 'news':
      return { ...base, category: extras.category || undefined, is_featured: extras.isFeatured ?? false, translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) } }
    case 'articles':
      return { ...base, category: extras.category || undefined, is_featured: extras.isFeatured ?? false, translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) } }
    case 'gallery': {
      const extra: Record<string, unknown> = {}
      if (extras.aspectRatio)  extra.aspect_ratio = extras.aspectRatio
      if (extras.photographer) extra.photographer = extras.photographer
      if (extras.shootDate)    extra.shoot_date   = extras.shootDate
      if (Array.isArray(extras.shots) && (extras.shots as ShotEntry[]).length > 0) extra.shots = extras.shots
      return {
        ...base,
        category:    extras.category || undefined,
        location:    extras.location || undefined,
        region:      extras.region   || undefined,
        is_featured: extras.isFeatured ?? false,
        extra,
        translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) },
      }
    }
    case 'services':
      return { ...base, product_type: 'service', price: extras.price ? Number(extras.price) : undefined, currency: extras.currency || undefined, is_featured: extras.isFeatured ?? false, extra: { category: extras.category || undefined, duration: extras.duration || undefined } }
    case 'destinations': {
      // island/province/country/lat/lng/shots are NOT real content_items
      // columns — must be nested under `extra` (see file header comment),
      // not sent top-level like the old dedicated `destinations` table.
      const extra: Record<string, unknown> = {}
      if (extras.island)   extra.island   = extras.island
      if (extras.province) extra.province = extras.province
      if (extras.country)  extra.country  = extras.country
      if (extras.lat)       extra.lat      = Number(extras.lat)
      if (extras.lng)       extra.lng      = Number(extras.lng)
      if (Array.isArray(extras.shots) && (extras.shots as ShotEntry[]).length > 0) extra.shots = extras.shots
      return {
        ...base,
        region:      extras.region || undefined,
        is_featured: extras.isFeatured ?? false,
        extra,
        translation: { locale, title, excerpt: excerpt || undefined },
      }
    }
    case 'products': {
      const extra: ProductExtra = {}
      if (extras.category)  extra.category  = extras.category  as ProductCategory
      if (extras.brand)     extra.brand     = extras.brand     as string
      if (extras.gender)    extra.gender    = extras.gender    as string
      if (extras.skin_type) extra.skin_type = extras.skin_type as string
      if (extras.volume)    extra.volume    = extras.volume    as string
      if (extras.shade)     extra.shade     = extras.shade     as string
      if (extras.color)     extra.color     = extras.color     as string
      if (extras.material)  extra.material  = extras.material  as string
      if (Array.isArray(extras.sizes) && (extras.sizes as string[]).length > 0) extra.sizes = extras.sizes as string[]
      return {
        ...base,
        product_type: (extras.productType as ProductType) || 'product',
        price:        extras.price ? Number(extras.price) : undefined,
        is_featured:  extras.isFeatured ?? false,
        // Real FK columns (migration 085) — deliberately top-level, not
        // nested in `extra`, unlike everything above.
        category_id:  (extras.categoryId as string) || undefined,
        brand_id:     (extras.brandId as string) || undefined,
        is_digital:      extras.isDigital ?? false,
        digital_file_url: extras.isDigital ? ((extras.digitalFileUrl as string) || undefined) : undefined,
        // Shipping attributes (migration 089) — see resolveProductWeightGrams's
        // docstring. Length/width/height are sent as-entered; weight falls back
        // to the volumetric estimate when left blank and dimensions exist.
        weight_grams:      extras.isDigital ? undefined : (resolveProductWeightGrams(extras) ?? undefined),
        length_cm:         extras.lengthCm ? Number(extras.lengthCm) : undefined,
        width_cm:          extras.widthCm  ? Number(extras.widthCm)  : undefined,
        height_cm:         extras.heightCm ? Number(extras.heightCm) : undefined,
        biteship_category: (extras.biteshipCategory as string) || 'others',
        // 'tags' was accepted as a param here but never forwarded — every
        // other module below sends it, products silently didn't (2026-07-17
        // audit finding: typing tags on a product and saving discarded them
        // with no error). products.tags is a real column (selected in
        // products.routes.ts's GET) — fixed to match every other module.
        tags,
        extra,
      }
    }
    case 'brands':
      // category is a plain content_items column (free text, e.g. 'payment'/
      // 'courier') — link_url has no dedicated column, nests under extra.
      return {
        ...base,
        category:    extras.category || undefined,
        is_featured: extras.isFeatured ?? false,
        extra:       extras.linkUrl ? { link_url: extras.linkUrl } : {},
        translation: { locale, title },
      }
    case 'collections':
      return { ...base, collection_type: extras.collectionType || 'collection', is_featured: extras.isFeatured ?? false }
    case 'campaigns':
      return {
        ...base,
        cta_label: extras.ctaLabel || undefined,
        cta_url: extras.ctaUrl || undefined,
        start_date: extras.startDate || undefined,
        end_date: extras.endDate || undefined,
        is_featured: extras.isFeatured ?? false,
        extra: (Array.isArray(extras.promoStrip) && (extras.promoStrip as PromoStripItem[]).length > 0)
          ? { promo_strip: extras.promoStrip }
          : undefined,
        translation: { locale, title, excerpt: excerpt || undefined, body: encodeBody(body) },
      }
    default:
      return base
  }
}

function buildUpdatePatch(
  module: SimpleModule, _title: string,
  coverImage: string | null, tags: string[], status: ContentStatus,
  extras: Record<string, unknown>,
): Record<string, unknown> {
  const base: Record<string, unknown> = { cover_image: coverImage ?? null, status }
  switch (module) {
    case 'stories':      return { ...base, tags, category: extras.category || null, location: extras.location || null, region: extras.region || null, is_featured: extras.isFeatured ?? false }
    case 'journal':      return { ...base, category: extras.category || null, is_featured: extras.isFeatured ?? false }
    case 'blog':         return { ...base, category: extras.category || null, is_featured: extras.isFeatured ?? false }
    case 'portfolio': {
      // 2026-08-22 (bug audit) — case-study fields routed into extra JSONB,
      // same pattern as gallery's photographer/shoot_date/shots below.
      const extra: Record<string, unknown> = {}
      if (extras.clientName)   extra.client_name   = extras.clientName
      if (extras.projectDate)  extra.project_date  = extras.projectDate
      if (extras.externalLink) extra.external_link = extras.externalLink
      if (Array.isArray(extras.shots) && (extras.shots as ShotEntry[]).length > 0) extra.shots = extras.shots
      return { ...base, tags, category: extras.category || null, is_featured: extras.isFeatured ?? false, extra }
    }
    case 'news':         return { ...base, category: extras.category || null, is_featured: extras.isFeatured ?? false }
    case 'articles':     return { ...base, category: extras.category || null, is_featured: extras.isFeatured ?? false }
    case 'gallery': {
      const extra: Record<string, unknown> = {}
      if (extras.aspectRatio)  extra.aspect_ratio = extras.aspectRatio
      if (extras.photographer) extra.photographer = extras.photographer
      if (extras.shootDate)    extra.shoot_date   = extras.shootDate
      if (Array.isArray(extras.shots) && (extras.shots as ShotEntry[]).length > 0) extra.shots = extras.shots
      return {
        ...base,
        tags,
        category:    extras.category || null,
        location:    extras.location || null,
        region:      extras.region   || null,
        is_featured: extras.isFeatured ?? false,
        extra,
      }
    }
    case 'services':     return { ...base, price: extras.price ? Number(extras.price) : null, currency: extras.currency || null, is_featured: extras.isFeatured ?? false, extra: { category: extras.category || null, duration: extras.duration || null } }
    case 'destinations': {
      // See buildCreatePayload's destinations case — same extra-routing fix.
      const extra: Record<string, unknown> = {}
      if (extras.island)   extra.island   = extras.island
      if (extras.province) extra.province = extras.province
      if (extras.country)  extra.country  = extras.country
      if (extras.lat)       extra.lat      = Number(extras.lat)
      if (extras.lng)       extra.lng      = Number(extras.lng)
      if (Array.isArray(extras.shots) && (extras.shots as ShotEntry[]).length > 0) extra.shots = extras.shots
      return {
        ...base,
        region:      extras.region || null,
        is_featured: extras.isFeatured ?? false,
        extra,
      }
    }
    case 'products': {
      const extra: ProductExtra = {}
      if (extras.category)  extra.category  = extras.category  as ProductCategory
      if (extras.brand)     extra.brand     = extras.brand     as string
      if (extras.gender)    extra.gender    = extras.gender    as string
      if (extras.skin_type) extra.skin_type = extras.skin_type as string
      if (extras.volume)    extra.volume    = extras.volume    as string
      if (extras.shade)     extra.shade     = extras.shade     as string
      if (extras.color)     extra.color     = extras.color     as string
      if (extras.material)  extra.material  = extras.material  as string
      if (Array.isArray(extras.sizes) && (extras.sizes as string[]).length > 0) extra.sizes = extras.sizes as string[]
      return {
        ...base,
        product_type: (extras.productType as ProductType) || 'product',
        price:        extras.price ? Number(extras.price) : null,
        is_featured:  extras.isFeatured ?? false,
        category_id:  (extras.categoryId as string) || null,
        brand_id:     (extras.brandId as string) || null,
        is_digital:      extras.isDigital ?? false,
        digital_file_url: extras.isDigital ? ((extras.digitalFileUrl as string) || null) : null,
        weight_grams:      extras.isDigital ? null : resolveProductWeightGrams(extras),
        length_cm:         extras.lengthCm ? Number(extras.lengthCm) : null,
        width_cm:          extras.widthCm  ? Number(extras.widthCm)  : null,
        height_cm:         extras.heightCm ? Number(extras.heightCm) : null,
        biteship_category: (extras.biteshipCategory as string) || 'others',
        // See buildCreatePayload's products case — same forgotten-tags fix.
        tags,
        extra,
      }
    }
    case 'brands':
      return {
        ...base,
        category:    extras.category || null,
        is_featured: extras.isFeatured ?? false,
        extra:       extras.linkUrl ? { link_url: extras.linkUrl } : {},
      }
    case 'collections':  return { ...base, collection_type: extras.collectionType || 'collection', is_featured: extras.isFeatured ?? false }
    case 'campaigns':
      return {
        ...base,
        cta_label: extras.ctaLabel || null,
        cta_url: extras.ctaUrl || null,
        start_date: extras.startDate || null,
        end_date: extras.endDate || null,
        is_featured: extras.isFeatured ?? false,
        extra: (Array.isArray(extras.promoStrip) && (extras.promoStrip as PromoStripItem[]).length > 0)
          ? { promo_strip: extras.promoStrip }
          : {},
      }
    default:             return base
  }
}

/**
 * Reusable "shot album" editor — a repeatable list of { url, title, sub }
 * frames, used by both gallery items and destinations (extra.shots). No
 * prior array-of-objects `extra` field existed in this file to copy from
 * (products.extra.sizes is an array of strings, not objects) — built fresh
 * to match the shared `GalleryShot` shape read by the public website
 * (apps/website/composables/repositories/parseShots.ts: url/title/sub,
 * with `image`/`src`/`caption` accepted as aliases on read for resilience).
 */
function ShotsEditor({
  shots, onChange, folder,
}: {
  shots: ShotEntry[]
  onChange: (next: ShotEntry[]) => void
  folder: string
}) {
  const updateShot = (i: number, patch: Partial<ShotEntry>) => {
    onChange(shots.map((s, idx) => (idx === i ? { ...s, ...patch } : s)))
  }
  const removeShot = (i: number) => onChange(shots.filter((_, idx) => idx !== i))
  const addShot = () => onChange([...shots, { url: '' }])

  return (
    <div className="space-y-3">
      {shots.map((shot, i) => (
        <div key={i} className="rounded-lg border border-[var(--lito-border)] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-body text-xs font-semibold text-[var(--text-muted)]">Shot {i + 1}</span>
            <button
              type="button"
              onClick={() => removeShot(i)}
              className="font-body text-xs text-[var(--s-danger)] hover:underline"
            >
              Remove
            </button>
          </div>
          <ImageUploader value={shot.url || null} onChange={(url) => updateShot(i, { url: url ?? '' })} folder={folder} />
          <FormField
            label="Title"
            value={shot.title ?? ''}
            onChange={(e) => updateShot(i, { title: e.target.value })}
            placeholder="e.g. Underpass, blue hour"
          />
          <FormField
            label="Subtitle"
            value={shot.sub ?? ''}
            onChange={(e) => updateShot(i, { sub: e.target.value })}
            placeholder="e.g. FIZ-R200 Shell Jacket"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={addShot}
        className="cms-btn cms-btn-ghost cms-btn-sm w-full justify-center"
      >
        + Add Shot
      </button>
    </div>
  )
}

/**
 * campaigns.extra.promo_strip editor (WEB-007/CMS-012) — a short repeater
 * of { value, label } stat pairs (e.g. "20%" / "Off Sitewide"), rendered on
 * the Fashion Promo/Campaign detail page as the compact strip directly
 * under the hero (reference Fashion Promo.html's .promo-strip; website
 * side: StatisticsSection.vue's new `variant="strip"`). Modeled on
 * ShotsEditor above — same add/remove-closure pattern, just two plain text
 * fields per item instead of an image + two fields.
 */
function PromoStripEditor({
  items, onChange,
}: {
  items: PromoStripItem[]
  onChange: (next: PromoStripItem[]) => void
}) {
  const updateItem = (i: number, patch: Partial<PromoStripItem>) => {
    onChange(items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)))
  }
  const removeItem = (i: number) => onChange(items.filter((_, idx) => idx !== i))
  const addItem = () => onChange([...items, { value: '', label: '' }])

  return (
    <div className="space-y-3">
      {items.map((item, i) => (
        <div key={i} className="rounded-lg border border-[var(--lito-border)] p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-body text-xs font-semibold text-[var(--text-muted)]">Stat {i + 1}</span>
            <button
              type="button"
              onClick={() => removeItem(i)}
              className="font-body text-xs text-[var(--s-danger)] hover:underline"
            >
              Remove
            </button>
          </div>
          <FormField
            label="Value"
            value={item.value}
            onChange={(e) => updateItem(i, { value: e.target.value })}
            placeholder="e.g. 20%"
          />
          <FormField
            label="Label"
            value={item.label}
            onChange={(e) => updateItem(i, { label: e.target.value })}
            placeholder="e.g. Off Sitewide"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={addItem}
        className="cms-btn cms-btn-ghost cms-btn-sm w-full justify-center"
      >
        + Add Stat
      </button>
    </div>
  )
}

function UnitInputField({
  label,
  unit,
  value,
  onChange,
  placeholder,
  hint,
  required,
  min,
  step,
}: {
  label: string
  unit: string
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  placeholder?: string
  hint?: string
  required?: boolean
  min?: string
  step?: string
}) {
  const fieldId = label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="cms-label">
        {label}
        {required && <span className="text-[var(--s-danger)] ml-0.5">*</span>}
      </label>
      <div className="flex w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--lito-border)] bg-[var(--cms-card-bg)] transition-colors duration-200 focus-within:border-[var(--lito-ink)]">
        <input
          id={fieldId}
          type="number"
          min={min}
          step={step}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="min-w-0 flex-1 border-none bg-transparent px-3 py-2 font-body text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
        />
        <span className="inline-flex shrink-0 items-center border-l border-[var(--lito-border)] px-3 font-body text-[13px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
          {unit}
        </span>
      </div>
      {hint && <p className="font-body text-xs text-[var(--text-muted)]">{hint}</p>}
    </div>
  )
}

function renderModuleExtras(
  module: SimpleModule | null,
  extras: Record<string, unknown>,
  setExtra: (key: string, value: unknown) => void,
  /** products-only reference data for the Category / Brand pickers below. */
  productPickers?: { categories: Category[]; brands: Brand[] },
): React.ReactNode {
  switch (module) {
    case 'stories':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Story Details</h3>
          <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Wedding" />
          <LocationInput kind="place" label="Location" value={extras.location as string ?? ''} onChange={(v) => setExtra('location', v)} placeholder="e.g. Bali" />
          <LocationInput kind="region" label="Region" value={extras.region as string ?? ''} onChange={(v) => setExtra('region', v)} placeholder="e.g. Ubud" />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'journal':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Post Details</h3>
          <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Behind the scenes" />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'blog':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Blog Details</h3>
          <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Tips" />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'portfolio':
      return (
        <>
          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Portfolio Details</h3>
            <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Photography" />
            {/* 2026-08-22 (bug audit) — client/project date/external link
                added: the backend's `extra` JSONB already supported
                arbitrary case-study fields, but nothing in this editor wrote
                to it for portfolio, so case-study content was structurally
                impossible to enter. Mirrors gallery's photographer/shootDate
                pattern above. */}
            <FormField label="Client" value={extras.clientName as string ?? ''} onChange={(e) => setExtra('clientName', e.target.value)} placeholder="e.g. Studio Anka" />
            <FormField label="Project Date" type="date" value={extras.projectDate as string ?? ''} onChange={(e) => setExtra('projectDate', e.target.value)} />
            <FormField label="External Link" value={extras.externalLink as string ?? ''} onChange={(e) => setExtra('externalLink', e.target.value)} placeholder="https://..." />
            <div className="flex items-center justify-between">
              <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
              <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
            </div>
          </div>
          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">
              Project Gallery
              <span className="font-body text-xs font-normal text-[var(--text-muted)] ml-1.5">
                — extra images shown on the portfolio detail page
              </span>
            </h3>
            <ShotsEditor
              shots={(extras.shots as ShotEntry[]) ?? []}
              onChange={(next) => setExtra('shots', next)}
              folder="portfolio/shots"
            />
          </div>
        </>
      )
    case 'news':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">News Details</h3>
          <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Announcement" />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'articles':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Article Details</h3>
          <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Guide" />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'gallery':
      return (
        <>
          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Gallery Item Details</h3>
            <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Landscape" />
            <LocationInput kind="place" label="Location" value={extras.location as string ?? ''} onChange={(v) => setExtra('location', v)} placeholder="e.g. Bali" />
            <LocationInput kind="region" label="Region" value={extras.region as string ?? ''} onChange={(v) => setExtra('region', v)} placeholder="e.g. Ubud" />
            <FormField label="Photographer" value={extras.photographer as string ?? ''} onChange={(e) => setExtra('photographer', e.target.value)} placeholder="e.g. Karin Wijaya" />
            <FormField label="Shoot Date"   type="date" value={extras.shootDate as string ?? ''} onChange={(e) => setExtra('shootDate', e.target.value)} />
            <div className="space-y-1.5">
              <label className="cms-label">Aspect Ratio</label>
              <Select
                className="w-full"
                value={extras.aspectRatio as string ?? ''}
                onChange={(v) => setExtra('aspectRatio', v)}
                options={[
                  { value: '', label: '— Default (3:4) —' },
                  { value: '3:4', label: 'Portrait (3:4)' },
                  { value: '4:3', label: 'Landscape (4:3)' },
                  { value: '1:1', label: 'Square (1:1)' },
                  { value: '16:9', label: 'Widescreen (16:9)' },
                ]}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
              <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
            </div>
          </div>
          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">
              Shot Album
              <span className="font-body text-xs font-normal text-[var(--text-muted)] ml-1.5">
                — extra frames shown in the gallery detail lightbox
              </span>
            </h3>
            <ShotsEditor
              shots={(extras.shots as ShotEntry[]) ?? []}
              onChange={(next) => setExtra('shots', next)}
              folder="gallery/shots"
            />
          </div>
        </>
      )
    case 'services':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Service Details</h3>
          <CategoryInput value={extras.category as string ?? ''} onChange={(v) => setExtra('category', v)} placeholder="e.g. Wedding" />
          <div className="grid grid-cols-2 gap-2">
            <FormField label="Price"    type="number" value={String(extras.price    ?? '')} onChange={(e) => setExtra('price',    e.target.value)} placeholder="0" />
            <FormField label="Currency" value={String(extras.currency ?? 'IDR')}            onChange={(e) => setExtra('currency', e.target.value)} placeholder="IDR"       maxLength={FIELD_LIMITS.CURRENCY} />
          </div>
          <FormField label="Duration" value={extras.duration as string ?? ''} onChange={(e) => setExtra('duration', e.target.value)} placeholder="e.g. 2 hours"            maxLength={FIELD_LIMITS.DURATION} />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'destinations':
      return (
        <>
          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Location Details</h3>
            <LocationInput kind="island" label="Island" value={extras.island as string ?? ''} onChange={(v) => setExtra('island', v)} placeholder="e.g. Bali" />
            <LocationInput kind="region" label="Region" value={extras.region as string ?? ''} onChange={(v) => setExtra('region', v)} placeholder="e.g. Ubud" />
            <LocationInput kind="province" label="Province" value={extras.province as string ?? ''} onChange={(v) => setExtra('province', v)} placeholder="e.g. Bali" />
            <LocationInput kind="country" label="Country" value={extras.country as string ?? ''} onChange={(v) => setExtra('country', v)} placeholder="Indonesia" />
            <div className="grid grid-cols-2 gap-2">
              <FormField label="Lat" type="number" value={String(extras.lat ?? '')} onChange={(e) => setExtra('lat', e.target.value)} placeholder="-8.409" />
              <FormField label="Lng" type="number" value={String(extras.lng ?? '')} onChange={(e) => setExtra('lng', e.target.value)} placeholder="115.188" />
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
              <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
            </div>
          </div>
          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">
              Shot Album
              <span className="font-body text-xs font-normal text-[var(--text-muted)] ml-1.5">
                — campaign/location photos shown in the destination detail lightbox
              </span>
            </h3>
            <ShotsEditor
              shots={(extras.shots as ShotEntry[]) ?? []}
              onChange={(next) => setExtra('shots', next)}
              folder="destinations/shots"
            />
          </div>
        </>
      )
    case 'products': {
      const cat = (extras.category as string) || ''
      const sizes = (extras.sizes as string[]) || []
      const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
      const toggleSize = (sz: string) => {
        const next = sizes.includes(sz) ? sizes.filter((s) => s !== sz) : [...sizes, sz]
        setExtra('sizes', next)
      }
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Product Details</h3>

          {/* Type */}
          <div className="space-y-1.5">
            <label className="cms-label">Type <span className="text-[var(--s-danger)] ml-0.5">*</span></label>
            <Select
              className="w-full"
              value={extras.productType as string ?? 'product'}
              onChange={(v) => setExtra('productType', v)}
              options={[
                { value: 'product', label: 'Product' },
                { value: 'service', label: 'Service' },
                { value: 'package', label: 'Package' },
              ]}
            />
          </div>

          {/* Digital product — real top-level column (is_digital), gates
              whether checkout asks for a shipping address at all (Task
              #28). File upload itself reuses the Media Library (any file
              type in the ALLOWED_TYPES allowlist, including zip/pdf/epub
              since migration alongside this feature) — paste the resulting
              URL here rather than a dedicated uploader widget. */}
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Digital product (no shipping)</span>
            <Switch
              checked={!!(extras.isDigital)}
              onChange={(v) => { setExtra('isDigital', v); if (!v) setExtra('digitalFileUrl', '') }}
            />
          </div>
          {!!(extras.isDigital) && (
            <FormField
              label="Digital file URL"
              value={extras.digitalFileUrl as string ?? ''}
              onChange={(e) => setExtra('digitalFileUrl', e.target.value)}
              placeholder="https://…"
              hint="Upload the file on the Media Library page first, then paste its URL here. Sent to the customer once payment is confirmed."
            />
          )}

          {/* Shipping — real columns (weight_grams/length_cm/width_cm/
              height_cm/biteship_category, migration 089). Required by the
              Biteship Rates API for any physical (non-digital) product; the
              backend hard-blocks publishing without weight_grams. Added
              2026-07-17 — this editor previously had no input for any of
              these 5 fields at all, so a physical product could never be
              published. Weight is optional if all 3 dimensions are given —
              resolveProductWeightGrams() estimates it (industry-standard
              volumetric divisor 6000) at save time; the live estimate below
              is shown so the seller can see what will be used. */}
          {!extras.isDigital && (
            <div className="space-y-3 pt-1 border-t border-[var(--lito-border)]">
              <label className="cms-label pt-2 block">Shipping</label>
              <UnitInputField
                label="Weight"
                unit="gram"
                min="0"
                step="1"
                required
                value={extras.weightGrams as string ?? ''}
                onChange={(e) => setExtra('weightGrams', e.target.value)}
                placeholder="0"
                hint={(() => {
                  if (extras.weightGrams) return 'Required for shipping rate calculation at checkout.'
                  const l = extras.lengthCm ? Number(extras.lengthCm) : null
                  const w = extras.widthCm  ? Number(extras.widthCm)  : null
                  const h = extras.heightCm ? Number(extras.heightCm) : null
                  if (l && w && h) {
                    return `No weight entered - will use estimated volumetric weight from dimensions: ~${computeVolumetricWeightGrams(l, w, h)} g.`
                  }
                  return 'Required before publish. Enter weight manually, or fill parcel size below for automatic volumetric estimate.'
                })()}
              />

              <div className="rounded-lg border border-[var(--lito-border)] bg-[var(--cms-surface-2)] p-3 space-y-2.5">
                <p className="font-body text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Parcel Size
                </p>
                <div className="flex flex-col gap-2">
                  <UnitInputField
                    label="Length"
                    unit="cm"
                    min="0"
                    step="0.1"
                    value={extras.lengthCm as string ?? ''}
                    onChange={(e) => setExtra('lengthCm', e.target.value)}
                    placeholder="0"
                  />
                  <UnitInputField
                    label="Width"
                    unit="cm"
                    min="0"
                    step="0.1"
                    value={extras.widthCm as string ?? ''}
                    onChange={(e) => setExtra('widthCm', e.target.value)}
                    placeholder="0"
                  />
                  <UnitInputField
                    label="Height"
                    unit="cm"
                    min="0"
                    step="0.1"
                    value={extras.heightCm as string ?? ''}
                    onChange={(e) => setExtra('heightCm', e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="cms-label">Shipping Category (Biteship)</label>
                <Select
                  className="w-full"
                  value={extras.biteshipCategory as string ?? 'others'}
                  onChange={(v) => setExtra('biteshipCategory', v)}
                  options={[
                    { value: 'fashion',          label: 'Fashion' },
                    { value: 'healthcare',       label: 'Healthcare' },
                    { value: 'food_and_drink',   label: 'Food & Drink' },
                    { value: 'electronic',       label: 'Electronic' },
                    { value: 'beauty',           label: 'Beauty' },
                    { value: 'outdoor_gear',     label: 'Outdoor Gear' },
                    { value: 'home_accessories', label: 'Home Accessories' },
                    { value: 'hobby',            label: 'Hobby' },
                    { value: 'collection',       label: 'Collection' },
                    { value: 'sparepart',        label: 'Sparepart' },
                    { value: 'groceries',        label: 'Groceries' },
                    { value: 'frozen_food',      label: 'Frozen Food' },
                    { value: 'others',           label: 'Others' },
                  ]}
                />
                <p className="font-body text-xs text-[var(--text-muted)]">Used by the courier (Biteship) to assign the correct handling/rate — separate from the storefront Category above.</p>
              </div>
            </div>
          )}

          {/* Category — real site taxonomy (categories table, migration 085).
              Determines where the product shows up in nav/filtering, NOT
              which extra fields appear below (that's "Attributes" further
              down). Empty until categories are added on the Categories page. */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="cms-label">Category</label>
              <Link to="/categories" className="font-body text-[11px] text-[var(--lito-teal)] hover:underline">Manage categories</Link>
            </div>
            <Select
              className="w-full"
              value={(extras.categoryId as string) ?? ''}
              onChange={(v) => setExtra('categoryId', v || null)}
              options={[
                { value: '', label: '— No category —' },
                ...(productPickers?.categories ?? []).map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
            {(productPickers?.categories?.length ?? 0) === 0 && (
              <p className="font-body text-xs text-[var(--text-muted)]">No categories yet — add one on the Categories page.</p>
            )}
          </div>

          {/* Brand — real content_items brand (content_type='brand',
              category='product'), migration 085. Reuses the same Brands
              module/page that already manages payment/courier logos —
              product brands just live in the same list under a 'product'
              category, distinguished by that field. */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="cms-label">Brand</label>
              <Link to="/brands/new" className="font-body text-[11px] text-[var(--lito-teal)] hover:underline">+ Add brand</Link>
            </div>
            <Select
              className="w-full"
              value={(extras.brandId as string) ?? ''}
              onChange={(v) => setExtra('brandId', v || null)}
              options={[
                { value: '', label: '— No brand —' },
                ...(productPickers?.brands ?? []).map((b) => ({ value: b.id, label: getTitle(b) })),
              ]}
            />
            {(productPickers?.brands?.length ?? 0) === 0 && (
              <p className="font-body text-xs text-[var(--text-muted)]">No product brands yet — add one on the Brands page with category "product".</p>
            )}
          </div>

          {/* Attributes — a fixed template that decides which of the
              category-specific fields below (sizes, skin type, shade…)
              appear. Independent of the real Category above — e.g. a
              product can be in the "Sale" category but still use the
              Fashion attribute template. */}
          <div className="space-y-1.5">
            <label className="cms-label">Attributes</label>
            <Select
              className="w-full"
              value={cat}
              onChange={(v) => {
                setExtra('category', v)
                // reset category-specific fields on change
                setExtra('sizes', [])
                setExtra('gender', '')
                setExtra('skin_type', '')
                setExtra('volume', '')
                setExtra('shade', '')
                setExtra('color', '')
                setExtra('material', '')
              }}
              options={[
                { value: '', label: '— None —' },
                { value: 'fashion', label: 'Fashion' },
                { value: 'skincare', label: 'Skin Care' },
                { value: 'beauty', label: 'Beauty' },
                { value: 'accessories', label: 'Accessories' },
                { value: 'food_beverage', label: 'Food & Beverage' },
                { value: 'other', label: 'Other' },
              ]}
            />
          </div>

          {/* ── Fashion fields ─────────────────────── */}
          {cat === 'fashion' && (
            <>
              <div className="space-y-1.5">
                <label className="cms-label">Available Sizes</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => toggleSize(sz)}
                      className={[
                        'px-2.5 py-1 rounded font-body text-xs font-semibold border transition-colors',
                        sizes.includes(sz)
                          ? 'bg-[var(--lito-teal)] text-white border-[var(--lito-teal)]'
                          : 'bg-transparent text-[var(--text-secondary)] border-[var(--lito-border)] hover:border-[var(--lito-teal)]',
                      ].join(' ')}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
                {sizes.length > 0 && (
                  <p className="font-body text-xs text-[var(--text-muted)]">Selected: {sizes.join(', ')}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="cms-label">Gender</label>
                <div className="flex gap-2">
                  {(['men', 'women', 'unisex'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setExtra('gender', extras.gender === g ? '' : g)}
                      className={[
                        'flex-1 py-1.5 rounded font-body text-xs font-semibold border transition-colors capitalize',
                        extras.gender === g
                          ? 'bg-[var(--lito-teal)] text-white border-[var(--lito-teal)]'
                          : 'bg-transparent text-[var(--text-secondary)] border-[var(--lito-border)] hover:border-[var(--lito-teal)]',
                      ].join(' ')}
                    >
                      {g === 'men' ? 'Men' : g === 'women' ? 'Women' : 'Unisex'}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ── Skincare fields ────────────────────── */}
          {cat === 'skincare' && (
            <>
              <div className="space-y-1.5">
                <label className="cms-label">Skin Type</label>
                <Select
                  className="w-full"
                  value={extras.skin_type as string ?? ''}
                  onChange={(v) => setExtra('skin_type', v)}
                  options={[
                    { value: '', label: '— All skin types —' },
                    { value: 'oily', label: 'Oily' },
                    { value: 'dry', label: 'Dry' },
                    { value: 'combination', label: 'Combination' },
                    { value: 'sensitive', label: 'Sensitive' },
                    { value: 'all', label: 'All types' },
                  ]}
                />
              </div>
              <FormField
                label="Volume / Size"
                value={extras.volume as string ?? ''}
                onChange={(e) => setExtra('volume', e.target.value)}
                placeholder="e.g. 100ml, 50g"
              />
            </>
          )}

          {/* ── Beauty fields ──────────────────────── */}
          {cat === 'beauty' && (
            <>
              <FormField
                label="Shade / Color Name"
                value={extras.shade as string ?? ''}
                onChange={(e) => setExtra('shade', e.target.value)}
                placeholder="e.g. Rose Petal, Nude 02"
              />
              <div className="space-y-1.5">
                <label className="cms-label">Skin Type</label>
                <Select
                  className="w-full"
                  value={extras.skin_type as string ?? ''}
                  onChange={(v) => setExtra('skin_type', v)}
                  options={[
                    { value: '', label: '— All skin types —' },
                    { value: 'oily', label: 'Oily' },
                    { value: 'dry', label: 'Dry' },
                    { value: 'combination', label: 'Combination' },
                    { value: 'sensitive', label: 'Sensitive' },
                    { value: 'all', label: 'All types' },
                  ]}
                />
              </div>
            </>
          )}

          {/* ── Accessories fields ─────────────────── */}
          {cat === 'accessories' && (
            <>
              <FormField
                label="Color"
                value={extras.color as string ?? ''}
                onChange={(e) => setExtra('color', e.target.value)}
                placeholder="e.g. Black, Gold"
              />
              <FormField
                label="Material"
                value={extras.material as string ?? ''}
                onChange={(e) => setExtra('material', e.target.value)}
                placeholder="e.g. Leather, Silver"
              />
            </>
          )}

          {/* ── Food & Beverage fields ─────────────── */}
          {cat === 'food_beverage' && (
            <FormField
              label="Weight / Volume"
              value={extras.volume as string ?? ''}
              onChange={(e) => setExtra('volume', e.target.value)}
              placeholder="e.g. 250g, 500ml"
            />
          )}

          {/* Price */}
          <FormField label="Price" type="number" value={String(extras.price ?? '')} onChange={(e) => setExtra('price', e.target.value)} placeholder="0" />

          {/* Featured */}
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    }
    case 'brands':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Brand Details</h3>
          <div className="space-y-1.5">
            <label className="cms-label">Category</label>
            {/* Free text: new categories can be typed straight in. "product" (migration 085) is what makes a
                brand selectable in the product editor's Brand picker. */}
            <Combobox
              allowCustom
              aria-label="Category"
              value={extras.category as string ?? ''}
              onChange={(v) => setExtra('category', v)}
              options={BRAND_CATEGORY_SUGGESTIONS.map((c) => ({ value: c, label: c }))}
              placeholder="e.g. payment, courier"
              maxLength={FIELD_LIMITS.CONTENT_CATEGORY}
            />
          </div>
          <FormField
            label="Link URL"
            value={extras.linkUrl as string ?? ''}
            onChange={(e) => setExtra('linkUrl', e.target.value)}
            placeholder="https://…"
          />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'collections':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Collection Details</h3>
          <div className="space-y-1.5">
            <label className="cms-label">Type</label>
            <Select
              className="w-full"
              value={(extras.collectionType as string) || 'collection'}
              onChange={(v) => setExtra('collectionType', v)}
              options={[
                { value: 'collection',  label: 'Product Collection' },
                { value: 'gallery',     label: 'Gallery' },
                { value: 'destination', label: 'Destination' },
                { value: 'category',    label: 'Category' },
              ]}
            />
            <p className="font-body text-[11px] text-[var(--text-faint)]">
              Locked per item, not just here — the backend rejects mixing item types within one collection
              once it has its first linked item (see Collection Items below). Only &ldquo;Product
              Collection&rdquo; is currently rendered on the storefront.
            </p>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
        </div>
      )
    case 'campaigns':
      return (
        <div className="cms-card p-4 space-y-3">
          <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Campaign Details</h3>
          <FormField label="CTA Label"  value={extras.ctaLabel  as string ?? ''} onChange={(e) => setExtra('ctaLabel',  e.target.value)} placeholder="Book Now" maxLength={FIELD_LIMITS.CTA_LABEL} />
          <FormField label="CTA URL"    value={extras.ctaUrl    as string ?? ''} onChange={(e) => setExtra('ctaUrl',    e.target.value)} placeholder="https://…" />
          <FormField label="Start Date" type="date" value={extras.startDate as string ?? ''} onChange={(e) => setExtra('startDate', e.target.value)} />
          <FormField label="End Date"   type="date" value={extras.endDate   as string ?? ''} onChange={(e) => setExtra('endDate',   e.target.value)} />
          <div className="flex items-center justify-between">
            <span className="font-body text-xs text-[var(--text-primary)]">Featured</span>
            <Switch checked={!!(extras.isFeatured)} onChange={(v) => setExtra('isFeatured', v)} />
          </div>
          {/* WEB-007/CMS-012: promo strip stats, Fashion template only —
              renders on the website only when at least one stat is set. */}
          <div className="pt-1 space-y-2">
            <span className="font-body text-xs font-semibold text-[var(--text-primary)]">Promo Strip Stats (Fashion)</span>
            <PromoStripEditor
              items={(extras.promoStrip as PromoStripItem[]) ?? []}
              onChange={(next) => setExtra('promoStrip', next)}
            />
          </div>
        </div>
      )
    default:
      return null
  }
}

// ── Component ─────────────────────────────────────────────────────────────

export default function SimpleContentEditorPage() {
  const { id }         = useParams<{ id: string }>()
  const { pathname }   = useLocation()
  const navigate       = useNavigate()
  const queryClient    = useQueryClient()
  const { activeSite } = useWebsiteStore()

  const module = (Object.keys(MODULE_CONFIG) as SimpleModule[]).find((k) =>
    pathname.startsWith(`/${k}/`)
  ) ?? null

  const config = module ? MODULE_CONFIG[module] : null
  const isNew  = pathname.endsWith('/new') || !id

  // ── Remote data (EDIT mode only) ─────────────────────────────────────

  const { data: entity, isLoading, error } = useQuery<AnyEntity>({
    queryKey:  ['simple-editor', module, id],
    queryFn:   () => config!.service.getById(id!),
    enabled:   !!config && !isNew && !!id,
    staleTime: 0,
  })

  // Reference data for the products Category/Brand pickers — fetched only
  // when actually editing a product, reusing the Categories module's own
  // service (taxonomy.service.ts) and the existing brandsService.
  const { data: categoriesData } = useQuery({
    queryKey:  ['simple-editor-categories', activeSite?.id],
    queryFn:   () => categoryService.getList(activeSite!.id),
    enabled:   module === 'products' && !!activeSite,
    staleTime: 2 * 60 * 1000,
  })
  const { data: brandsData } = useQuery({
    queryKey:  ['simple-editor-brands', activeSite?.id],
    queryFn:   () => brandsService.getList({ site_id: activeSite!.id }),
    enabled:   module === 'products' && !!activeSite,
    staleTime: 2 * 60 * 1000,
  })
  const productCategories = categoriesData?.data ?? []
  // Only brands seeded/created under the 'product' content_categories slug
  // (migration 085) are valid picks — payment/courier logo brands share the
  // same table/list but must not show up here.
  const productBrands = ((brandsData?.data ?? []) as Brand[]).filter((b) => b.category === 'product')

  // ── Locale (Phase 6) ─────────────────────────────────────────────────
  // Defaults to 'id' (identical to every existing org's actual default
  // today — a no-op for current data) and self-corrects to the org's real
  // primary locale once useOrgLocales() resolves, UNLESS the editor has
  // manually picked a locale via <LocaleSwitcher> already (localeTouched)
  // — otherwise switching to view an 'en' translation would keep getting
  // silently reset back to 'id' every time this effect re-runs.
  const { primaryLocale, isLoading: localesLoading } = useOrgLocales()
  const [locale,        setLocale]        = useState('id')
  const [localeTouched, setLocaleTouched] = useState(false)
  useEffect(() => {
    if (!localeTouched && !localesLoading && primaryLocale) setLocale(primaryLocale)
  }, [localeTouched, localesLoading, primaryLocale])
  const handleLocaleChange = useCallback((next: string) => {
    setLocale(next)
    setLocaleTouched(true)
  }, [])

  // ── Local state ──────────────────────────────────────────────────────

  const [title,      setTitle]      = useState('')
  const [slug,       setSlug]       = useState('')
  const [slugLocked, setSlugLocked] = useState(false)
  const [excerpt,    setExcerpt]    = useState('')
  const [body,       setBody]       = useState('')
  const [coverImage, setCoverImage] = useState<string | null>(null)
  const [tags,       setTags]       = useState<string[]>([])
  const [status,     setStatus]     = useState<ContentStatus>('draft')
  const [scheduledAt, setScheduledAt] = useState<string | null>(null)
  const [metaTitle,  setMetaTitle]  = useState('')
  const [metaDesc,   setMetaDesc]   = useState('')
  const [extras,     setExtras]     = useState<Record<string, unknown>>({})

  const [isSaving,     setIsSaving]     = useState(false)
  const [isPublishing, setIsPublishing] = useState(false)
  const [saveError,    setSaveError]    = useState<string | null>(null)
  const [lastSaved,    setLastSaved]    = useState<string | null>(null)

  const setExtra = useCallback((key: string, value: unknown) => {
    setExtras((prev) => ({ ...prev, [key]: value }))
  }, [])

  // Asks before leaving with edits that were not saved (the language switch reloads the fields, so it starts over).
  const { dialog: unsavedDialog, markSaved } = useUnsavedChangesGuard(
    { title, slug, excerpt, body, coverImage, tags, status, scheduledAt, metaTitle, metaDesc, extras },
    { ready: isNew || !!entity, resetKey: locale },
  )

  // Auto-generate slug from title in CREATE mode
  useEffect(() => {
    if (isNew && !slugLocked && title) setSlug(slugify(title))
  }, [isNew, slugLocked, title])

  // Hydrate entity-level (non-translated) fields from entity (EDIT mode).
  // Deliberately does NOT depend on `locale` — cover image/tags/status/slug/
  // extras are shared across every locale of the same entity, not per-locale.
  useEffect(() => {
    if (!entity || !module) return
    setCoverImage(getCoverImage(entity) || null)
    setTags((entity as { tags?: string[] }).tags ?? [])
    setStatus((entity as { status?: ContentStatus }).status ?? 'draft')
    setScheduledAt((entity as { publish_at?: string | null; published_at?: string | null }).publish_at ?? (entity as { published_at?: string | null }).published_at ?? null)
    setSlug(getEntitySlug(entity))
    setSlugLocked(true)
    setExtras(getModuleExtras(entity, module))
  }, [entity, module])

  // Hydrate translation-level fields (EDIT mode) — re-runs whenever the
  // selected locale changes (Phase 6 — see <LocaleSwitcher> below) so
  // switching locale shows THAT locale's title/excerpt/body instead of
  // whatever locale loaded first. No translation for the selected locale
  // yet → blank fields (a new, not-yet-created translation), not another
  // locale's content silently mislabeled (see getEntityTranslation's
  // updated fallback behavior above).
  useEffect(() => {
    if (!entity || !module) return
    const t = getEntityTranslation(entity, module, locale)
    setTitle(t?.displayTitle ?? '')
    setExcerpt(t?.displayExcerpt ?? '')
    setBody(decodeBody(t?.body))
    setMetaTitle(t?.meta_title ?? '')
    setMetaDesc(t?.meta_description ?? '')
  }, [entity, module, locale])

  // ── Autosave (EDIT mode only — 2s debounce on any field change) ──────────
  // Mirrors the pattern in EditorShell.tsx. Skips NEW mode (no entity yet).
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasHydrated   = useRef(false)

  useEffect(() => {
    // Mark hydrated after first entity load
    if (entity) hasHydrated.current = true
  }, [entity])

  useEffect(() => {
    // Only autosave in EDIT mode after initial hydration, and when not already saving
    if (isNew || !hasHydrated.current || isSaving) return
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    autosaveTimer.current = setTimeout(() => {
      void doSave(undefined, { auto: true })
    }, 2_000)
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, excerpt, body, coverImage, tags, metaTitle, metaDesc, extras])

  // ── Save ─────────────────────────────────────────────────────────────

  const doSave = useCallback(
    async (nextStatus?: ContentStatus, opts?: { auto?: boolean }) => {
      if (!config || !module) return
      // Local (blob:) files are uploaded to the CDN ONLY on an explicit save.
      // Background autosave never uploads: while any file is still pending it
      // does nothing, so nothing half-saved (or a cleared image) reaches the API.
      if (opts?.auto && (hasBlobDeep(coverImage) || hasBlobDeep(extras))) return
      setSaveError(null)
      setIsSaving(true)
      const effectiveStatus = nextStatus ?? status

      // 6.4 fix: price was never required to save/publish a product. A NULL
      // price is coerced to 0 on the storefront (apps/website), which then
      // displays and adds-to-cart as "Rp 0" — a free product. Checkout does
      // reject it at the final step, but only after the shopper has already
      // gone through the motions; catching it here, at the moment an editor
      // actually publishes, is the preventable point. Draft saves are left
      // alone — a WIP product with no price yet is normal.
      if (module === 'products' && isPublishedStatus(effectiveStatus)) {
        const priceNum = extras.price ? Number(extras.price) : 0
        if (!priceNum || priceNum <= 0) {
          setIsSaving(false)
          setSaveError('Set a price before publishing — a product with no price would show as "Rp 0" (free) on the storefront.')
          return
        }
      }

      // Scheduled items need a go-live time, otherwise they would silently never appear on the website.
      if (effectiveStatus === 'scheduled' && !scheduledAt) {
        setIsSaving(false)
        setSaveError('Pick the date and time this should go live, or choose another visibility.')
        return
      }
      const scheduleFields: Record<string, unknown> = effectiveStatus === 'scheduled' && scheduledAt
        ? { [module === 'products' ? 'publish_at' : 'published_at']: scheduledAt }
        : {}

      try {
        // Explicit save → upload pending local files now, swap in the CDN URLs.
        const resolvedCover = await resolveBlobDeep(coverImage) as string | null
        const resolvedExtras = await resolveBlobDeep(extras) as Record<string, unknown>
        if (resolvedCover !== coverImage) setCoverImage(resolvedCover)
        if (resolvedExtras !== extras) setExtras(resolvedExtras)

        if (isNew) {
          if (!activeSite?.id) throw new Error('No active site selected')
          if (!title.trim())   throw new Error('Title is required')
          if (!slug.trim())    throw new Error('Slug is required')

          // Brands: case-insensitive duplicate check within the same
          // category. The DB only rejects an exact slug clash — two brands
          // named "Visa" / "VISA " under the same category would otherwise
          // both save fine as different slugs.
          if (module === 'brands') {
            const existing = await brandsService.getList({ site_id: activeSite.id })
            const normalizedTitle    = title.trim().toLowerCase()
            const normalizedCategory = String(extras.category ?? '').trim().toLowerCase()
            const clash = (existing.data ?? []).find((b) =>
              getTitle(b).trim().toLowerCase() === normalizedTitle
              && (b.category ?? '').trim().toLowerCase() === normalizedCategory,
            )
            if (clash) {
              throw new Error(`A brand named "${title.trim()}" already exists in the "${extras.category || 'uncategorized'}" category.`)
            }
          }

          const createPayload = {
            ...buildCreatePayload(
              module, slug.trim(), title.trim(), excerpt, body,
              resolvedCover, tags, effectiveStatus, resolvedExtras, activeSite.id, locale,
            ),
            ...scheduleFields,
          }
          const newEntity = await config.service.create(createPayload) as { id: string }

          // products/collections/services: create payload omits body — upsert translation separately
          if (module === 'products' || module === 'collections' || module === 'services') {
            await config.service.upsertTranslation(
              newEntity.id, locale,
              buildTranslationPayload(module, title, excerpt, body, metaTitle, metaDesc),
            )
          }

          if (module === 'products') void syncProductTags(activeSite.id, newEntity.id, tags)

          if (nextStatus) setStatus(nextStatus)
          setLastSaved(formatRelative(new Date().toISOString()))
          void queryClient.invalidateQueries({ queryKey: [module] })
          markSaved()
          navigate(`/${module}/${newEntity.id}/edit`, { replace: true })
        } else {
          if (!id) return

          await Promise.all([
            config.service.upsertTranslation(
              id, locale,
              buildTranslationPayload(module, title, excerpt, body, metaTitle, metaDesc),
            ),
            config.service.update(
              id,
              { ...buildUpdatePatch(module, title, resolvedCover, tags, effectiveStatus, resolvedExtras), ...scheduleFields },
            ),
          ])

          if (module === 'products' && activeSite?.id) void syncProductTags(activeSite.id, id, tags)

          if (nextStatus) setStatus(nextStatus)
          setLastSaved(formatRelative(new Date().toISOString()))
          void queryClient.invalidateQueries({ queryKey: [module] })
          markSaved()
        }
      } catch (err) {
        console.error('[SimpleContentEditor] save error', err)
        setSaveError(err instanceof Error ? err.message : 'Save failed. Please try again.')
      } finally {
        setIsSaving(false)
      }
    },
    [config, module, id, isNew, title, slug, excerpt, body, metaTitle, metaDesc,
     coverImage, tags, status, scheduledAt, extras, activeSite, queryClient, navigate, locale, markSaved],
  )

  const handleSave    = useCallback(() => doSave(), [doSave])
  // BUG FIX (2026-09-16, "unpublish doesn't work" audit): this used to write
  // the literal 'published' when toggling a record live. isPublishedStatus()
  // treats BOTH 'active' and 'published' as "is live" for DISPLAY purposes
  // (see its own doc comment in packages/ui-cms/src/types/api.types.ts) --
  // but that helper was only ever meant to paper over content_items already
  // seeded/written as 'active' by other code paths, not to license writing
  // 'published' as if it were an equally-valid value everywhere. Every
  // module this editor manages disagrees:
  //   - content_items (stories/journal/blog/portfolio/news/articles/gallery/
  //     destinations/brands/hero) and collections have a DB CHECK constraint
  //     that does NOT include 'published' at all (migrations/003_content.sql,
  //     migrations/DB.sql) -- every "Publish" click on any of these hit a
  //     real Postgres constraint-violation error (or, on create, a 400 from
  //     the POST route's own AJV schema enum, which also omits 'published').
  //   - campaigns' DB constraint DOES allow 'published', so that write
  //     "succeeded" with no error -- but apps/backend/src/shared/
  //     createContentModule.ts's public list/findBySlug routes hardcode
  //     `.eq('status', 'active')`, so a campaign "published" this way never
  //     appeared on the website at all: silently broken, not erroring.
  //   - products already gets this right on the READ side (LIVE_STATUSES =
  //     new Set(['active', 'published', 'scheduled']) in products.routes.ts),
  //     so writing 'active' here is a no-op change for products, not a
  //     regression.
  // Writing 'active' instead is valid for every one of these tables' CHECK
  // constraints and is what every public read path (content_items,
  // collections, campaigns, and products) actually filters on -- so
  // Publish/Unpublish now takes effect on the live website (all templates,
  // since this is the shared backend layer, not per-template code) instead
  // of erroring or silently doing nothing.
  const handlePublish = useCallback(() => {
    setIsPublishing(true)
    doSave(isPublishedStatus(status) ? 'draft' : 'active').finally(() => setIsPublishing(false))
  }, [doSave, status])

  // ── Guards ───────────────────────────────────────────────────────────

  if (!module || !config)  return <Navigate to="/" replace />
  if (!isNew && isLoading) return <DashboardSkeleton />
  if (!isNew && error)     return (
    <div className="p-8 text-center text-[var(--s-danger)] font-body">
      Failed to load content. Please go back and try again.
    </div>
  )

  const siteDomain = activeSite?.domain ?? 'yoursite.com'
  // 'products' added 2026-07-17 — the Tags card (and its <TagInput>) never
  // rendered for products at all, on top of the save-payload bug fixed
  // above; there was no way to even attempt entering a product tag before.
  // 'portfolio' added 2026-08-22 (bug audit) — the backend has always fully
  // supported tags/filtering (`?tag=`) for portfolio content_items, and the
  // live storefront actively renders them (PortfolioSection.vue tag pills,
  // PortfolioCarouselSection.vue's category-from-tags[0] fallback), but the
  // editor never exposed a Tags field, so that data could never be entered.
  const hasTags    = module === 'stories' || module === 'gallery' || module === 'products' || module === 'portfolio'

  // ── Render ───────────────────────────────────────────────────────────

  return (
    <>
    {unsavedDialog}
    <ContentEditorLayout
      title={isNew ? `New ${config.label}` : `Edit ${config.label}`}
      subtitle={isNew
        ? `${config.label}s › New`
        : `${config.label}s › ${title || slug || id}`
      }
      onBack={() => navigate(`/${module}`)}
      headerExtra={!isNew ? <LocaleSwitcher value={locale} onChange={handleLocaleChange} /> : undefined}
      sidebarContent={
        <>
          <PublishCard
            status={status}
            onStatusChange={setStatus}
            scheduledAt={scheduledAt}
            onScheduledAtChange={setScheduledAt}
            onSave={handleSave}
            onPublish={handlePublish}
            isSaving={isSaving}
            isPublishing={isPublishing}
            lastSaved={lastSaved}
          />

          <div className="cms-card p-4 space-y-3">
            <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Cover Image</h3>
            <ImageUploader
              value={coverImage}
              onChange={setCoverImage}
              folder={`${module}/covers`}
              // Brand logos are capped at 1MB (payment/courier marks, not
              // hero photography) — every other module keeps the
              // ImageUploader's default 5MB limit.
              maxBytes={module === 'brands' ? 1024 * 1024 : undefined}
            />
            <input
              type="text"
              value={coverImage ?? ''}
              onChange={(e) => setCoverImage(e.target.value || null)}
              placeholder="https://… or upload above"
              className="cms-input w-full text-xs"
            />
          </div>

          {hasTags && (
            <div className="cms-card p-4 space-y-3">
              <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">Tags</h3>
              <TagInput value={tags} onChange={setTags} placeholder="Add tag…" suggestTags />
            </div>
          )}

          {renderModuleExtras(module, extras, setExtra, { categories: productCategories, brands: productBrands })}

          <SeoCard
            metaTitle={metaTitle}
            metaDescription={metaDesc}
            slug={isNew ? slug : getEntitySlug(entity ?? {} as AnyEntity)}
            siteDomain={siteDomain}
            onMetaTitleChange={setMetaTitle}
            onMetaDescriptionChange={setMetaDesc}
          />
        </>
      }
    >
      <div className="flex justify-end">
        <AiDraftPanel
          module={module!}
          label={config.label}
          current={{ title, excerpt, body: stripForAi(body), metaTitle, metaDesc }}
          onApply={(d) => {
            if (typeof d.title === 'string') setTitle(d.title)
            if (typeof d.excerpt === 'string') setExcerpt(d.excerpt)
            if (typeof d.body === 'string') setBody(d.body)
            if (Array.isArray(d.tags)) setTags(d.tags)
            if (typeof d.metaTitle === 'string') setMetaTitle(d.metaTitle)
            if (typeof d.metaDesc === 'string') setMetaDesc(d.metaDesc)
            for (const k of ['price', 'material', 'color', 'duration'] as const) if (d[k] !== undefined) setExtra(k, String(d[k]))
          }}
        />
      </div>

      <div className="cms-card p-5 space-y-4">
        <FormField
          label="Title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={`${config.label} title…`}
          maxLength={FIELD_LIMITS.TITLE}
        />

        {isNew && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="cms-label">Slug</label>
              <span className="font-body text-[11px] text-[var(--text-faint)]">
                {slug.length}/{FIELD_LIMITS.SLUG}
              </span>
            </div>
            <div className="flex gap-2 items-center">
              <input
                type="text"
                value={slug}
                onChange={(e) => { setSlug(e.target.value); setSlugLocked(true) }}
                placeholder="url-friendly-slug"
                maxLength={FIELD_LIMITS.SLUG}
                className="cms-input flex-1 font-mono text-sm"
              />
              {slugLocked && (
                <button
                  type="button"
                  className="cms-btn cms-btn-ghost cms-btn-sm whitespace-nowrap"
                  onClick={() => { setSlugLocked(false); setSlug(slugify(title)) }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>
        )}

        <TextAreaField
          label="Excerpt"
          rows={2}
          value={excerpt}
          onChange={(e) => setExcerpt(e.target.value)}
          placeholder="Short description shown in listings…"
          hint="Used in list views and as meta description fallback."
          maxLength={FIELD_LIMITS.EXCERPT}
        />
      </div>

      <div className="cms-card p-5 space-y-3">
        <label className="cms-label">Content</label>
        <RichTextEditor
          value={body}
          onChange={setBody}
          placeholder="Write your content here…"
          minHeight={400}
        />
      </div>

      {module === 'products' && (
        <VariantsCard
          productId={isNew ? null : (id ?? null)}
          disabled={isNew}
          product={!isNew ? (entity as Product | undefined) : undefined}
          skuPrefix={slug ? slug.toUpperCase().replace(/[^A-Z0-9]+/g, '-') : ''}
          onSynced={() => void queryClient.invalidateQueries({ queryKey: ['simple-editor', module, id] })}
        />
      )}

      {module === 'collections' && (
        <CollectionItemsPanel
          collectionId={isNew ? null : (id ?? null)}
          collectionType={(extras.collectionType as string) || 'collection'}
          siteId={activeSite?.id ?? null}
        />
      )}

      {/* CMS-FORM-STANDARDIZATION-2026-09-08: same pattern as Collections
          above, backed by campaign_items instead of collection_items — see
          CampaignItemsPanel.tsx for why Campaigns doesn't get the
          collection_type gate or the type-locking restriction. */}
      {module === 'campaigns' && (
        <CampaignItemsPanel
          campaignId={isNew ? null : (id ?? null)}
          siteId={activeSite?.id ?? null}
        />
      )}

      {/* 2026-08-27 (collections-audit-2026-08-27.md Phase D): services are
          product_type='service' rows in the same `products` table as
          regular products (see this file's header comment), so
          item_type='product' is correct here too — same component as the
          product wizard's Collections card, not a special case. Portfolio
          deliberately does NOT get this (see CollectionMultiSelect's header
          comment for why). */}
      {module === 'services' && (
        <div className="cms-card p-5 space-y-1.5">
          <p className="cms-label">Collections</p>
          <CollectionMultiSelect itemId={isNew ? null : (id ?? null)} siteId={activeSite?.id ?? null} />
        </div>
      )}

      {module === 'services' && (isNew || !id
        ? <p className="font-body text-xs text-[var(--text-muted)]">Save the service first to set its booking schedule and related products.</p>
        : <OfferingPanel productId={id} />)}

      {saveError && (
        <div className="px-3 py-2 rounded-lg border border-[var(--cms-danger)] bg-[var(--cms-danger-bg)]" role="alert">
          <p className="font-body text-xs text-[var(--cms-danger)]">{saveError}</p>
        </div>
      )}
    </ContentEditorLayout>
    </>
  )
}
