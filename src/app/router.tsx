import { createBrowserRouter, Navigate } from 'react-router-dom'
import { RouteError } from '@litostudio/ui-cms'
import { lazy } from 'react'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { AuthLayout } from '@/layouts/AuthLayout'
import { S } from './RouteHelpers'

// Error / utility pages
const NotFoundPage      = lazy(() => import('@/modules/not-found/NotFoundPage'))
const UnauthorizedPage  = lazy(() => import('@/modules/not-found/UnauthorizedPage'))

// Auth pages
const LoginPage             = lazy(() => import('@/modules/auth/LoginPage'))
const TwoFactorGatePage    = lazy(() => import('@/modules/auth/TwoFactorGatePage'))
const SecurityPage         = lazy(() => import('@/modules/settings/security/SecurityPage'))
const ActivityPage = lazy(() => import('@/modules/settings/activity/ActivityPage'))
const AccountPage = lazy(() => import('@/modules/account/AccountPage'))
const RegisterPage          = lazy(() => import('@/modules/auth/RegisterPage'))
const ForgotPasswordPage    = lazy(() => import('@/modules/auth/ForgotPasswordPage'))
const ResetPasswordPage     = lazy(() => import('@/modules/auth/ResetPasswordPage'))
const EmailVerificationPage = lazy(() => import('@/modules/auth/EmailVerificationPage'))
const OAuthCallbackPage     = lazy(() => import('@/modules/auth/OAuthCallbackPage'))
const EmailVerifiedPage     = lazy(() => import('@/modules/auth/EmailVerifiedPage'))

// Dashboard pages
const DashboardPage    = lazy(() => import('@/modules/dashboard/DashboardPageContainer'))
const NotificationsPage = lazy(() => import('@/modules/notifications/NotificationsPageContainer'))
const StoriesPage      = lazy(() => import('@/modules/stories/StoriesPageContainer'))
const JournalPage      = lazy(() => import('@/modules/journal/JournalPageContainer'))
// 2026-08-10 (user-requested independence split): independent Blog and
// Portfolio CMS modules — no longer aliases of Stories.
const BlogPage         = lazy(() => import('@/modules/blog/BlogPageContainer'))
const PortfolioPage    = lazy(() => import('@/modules/portfolio/PortfolioPageContainer'))
// 2026-08-10 (user-requested independence split, follow-up to Blog/
// Portfolio): independent News and Article CMS modules — News no longer a
// website-only alias of Journal; Article had no CMS presence at all before.
const NewsPage          = lazy(() => import('@/modules/news/NewsPageContainer'))
const ArticlePage       = lazy(() => import('@/modules/article/ArticlePageContainer'))
const GalleryPage      = lazy(() => import('@/modules/gallery/GalleryPageContainer'))
const MediaPage        = lazy(() => import('@/modules/media/MediaPageContainer'))
const DestinationsPage = lazy(() => import('@/modules/destinations/DestinationsPageContainer'))
const BrandsPage       = lazy(() => import('@/modules/brands/BrandsPageContainer'))
const TeamPage         = lazy(() => import('@/modules/team/TeamPageContainer'))
const SettingsPage     = lazy(() => import('@/modules/settings/SettingsPageContainer'))
const SettingsTabs     = lazy(() => import('@/modules/settings/SettingsTabs'))
const CategoriesPage   = lazy(() => import('@/modules/taxonomy/CategoriesPageContainer'))
const TagsPage         = lazy(() => import('@/modules/taxonomy/TagsPageContainer'))
const ThemesPage       = lazy(() => import('@/modules/themes/ThemesPageContainer'))
const PagesPage        = lazy(() => import('@/modules/pages/PagesPageContainer'))
const PagesNewPage     = lazy(() => import('@/modules/pages/PagesNewPageContainer'))
const ProductsPage     = lazy(() => import('@/modules/products/ProductsPageContainer'))
const CollectionsPage  = lazy(() => import('@/modules/collections/CollectionsPageContainer'))
const ReviewsPage      = lazy(() => import('@/modules/reviews/ReviewsPageContainer'))
const FaqsPage         = lazy(() => import('@/modules/faqs/FaqsPageContainer'))
const FaqEditorPage    = lazy(() => import('@/modules/faqs/FaqEditorPage'))
const TeamMembersPage       = lazy(() => import('@/modules/team-members/TeamMembersPageContainer'))
const TeamMemberEditorPage  = lazy(() => import('@/modules/team-members/TeamMemberEditorPage'))
const CareersPage           = lazy(() => import('@/modules/careers/CareersPageContainer'))
const JobEditorPage         = lazy(() => import('@/modules/careers/JobEditorPage'))
const LegalPage        = lazy(() => import('@/modules/legal/LegalPageContainer'))
const OnboardingPage          = lazy(() => import('@/modules/onboarding/OnboardingPage'))
const GenerateContentPage     = lazy(() => import('@/modules/onboarding/GenerateContentPage'))
const PaymentPage             = lazy(() => import('@/modules/onboarding/PaymentPage'))
// Both resolve from the same @litostudio/ui-cms barrel dynamic import, so
// they share one lazy-loaded chunk (the package has no per-component
// subpath exports — see packages/ui-cms/package.json's "exports" field).
const BlockEditorPage          = lazy(() => import('@litostudio/ui-cms').then((m) => ({ default: m.BlockEditorPage })))
const PagePreviewPage          = lazy(() => import('@litostudio/ui-cms').then((m) => ({ default: m.PagePreviewPage })))
const SimpleContentEditorPage  = lazy(() => import('@/modules/editor/SimpleContentEditorPage'))
// Product-editor rebuild (grill-me 2026-07-22) — replaces
// SimpleContentEditorPage's products case (category/attributes/brand were
// hardcoded there against the legacy site-scoped tables).
const ProductWizardPage        = lazy(() => import('@/modules/products/wizard/ProductWizardPage'))
const AddonsPage         = lazy(() => import('@/modules/addons/AddonsPageContainer'))
const ServicesPage       = lazy(() => import('@/modules/services/ServicesPageContainer'))
const TestimonialsPage   = lazy(() => import('@/modules/testimonials/TestimonialsPageContainer'))
const PricingPage        = lazy(() => import('@/modules/pricing/PricingPageContainer'))
const HeroPage           = lazy(() => import('@/modules/hero/HeroPageContainer'))
const CommentsPage       = lazy(() => import('@/modules/comments/CommentsPageContainer'))
const CampaignsPage      = lazy(() => import('@/modules/campaigns/CampaignsPageContainer'))
const SeoPage            = lazy(() => import('@/modules/seo/SeoPageContainer'))
const LabelsPage         = lazy(() => import('@/modules/settings/labels/LabelsPageContainer'))
const BillingHistoryPage = lazy(() => import('@/modules/settings/billing/BillingHistoryPage'))
const InvoicePage = lazy(() => import('@/modules/settings/billing/InvoicePage'))
const AddonInvoicePage = lazy(() => import('@/modules/settings/billing/AddonInvoicePage'))
const WebsiteConnectionPage = lazy(() => import('@/modules/settings/connection/WebsiteConnectionPage'))
const LanguagesPage      = lazy(() => import('@/modules/settings/languages/LanguagesPageContainer'))

// Commerce + engagement pages
const OrdersPage         = lazy(() => import('@/modules/orders/OrdersPageContainer'))
const OrderDetailPage    = lazy(() => import('@/modules/orders/OrderDetailPage'))
const ReturnsPage        = lazy(() => import('@/modules/returns/ReturnsPage'))
const AccountingPage      = lazy(() => import('@/modules/accounting/AccountingPage'))
const FreelanceFlowPage   = lazy(() => import('@/modules/freelanceflow/FreelanceFlowPage'))
const FreelanceProjectPage = lazy(() => import('@/modules/freelanceflow/ProjectDetailPage'))
const PosShell           = lazy(() => import('@/modules/pos/PosShell'))
const SellView           = lazy(() => import('@/modules/pos/SellView'))
const HistoryView        = lazy(() => import('@/modules/pos/HistoryView'))
const TablesView         = lazy(() => import('@/modules/pos/TablesView'))
const PosSettingsView    = lazy(() => import('@/modules/pos/SettingsView'))
const PromotionsPage     = lazy(() => import('@/modules/promotions/PromotionsPageContainer'))
const PromotionFormPage  = lazy(() => import('@/modules/promotions/PromotionFormPage'))
const LoyaltyAccountsPage      = lazy(() => import('@/modules/loyalty/LoyaltyAccountsPageContainer'))
const LoyaltyAccountDetailPage = lazy(() => import('@/modules/loyalty/LoyaltyAccountDetailPage'))
const LoyaltySettingsPage      = lazy(() => import('@/modules/loyalty/LoyaltySettingsPage'))
const AffiliatePartnersPage       = lazy(() => import('@/modules/affiliate/AffiliatePartnersPageContainer'))
const AffiliatePartnerDetailPage  = lazy(() => import('@/modules/affiliate/AffiliatePartnerDetailPage'))
const ShippingOriginsPage = lazy(() => import('@/modules/shipping/ShippingOriginsPageContainer'))
const NewsletterPage     = lazy(() => import('@/modules/newsletter/NewsletterPageContainer'))
const MessagesPage       = lazy(() => import('@/modules/messages/MessagesPageContainer'))
const SupportPage        = lazy(() => import('@/modules/support/SupportPage'))
const ChatPage           = lazy(() => import('@/modules/chat/ChatPage'))

// Phase 5: Analytics, Domains, Deployments, CSV, AI Assistant
const AnalyticsPage      = lazy(() => import('@/modules/analytics/AnalyticsPageContainer'))
const DomainsPage        = lazy(() => import('@/modules/domains/DomainsPageContainer'))
const DeploymentsPage    = lazy(() => import('@/modules/deployments/DeploymentsPageContainer'))
const MassUploadPage     = lazy(() => import('@/modules/products/MassUploadPageContainer'))
const AiAssistantPage    = lazy(() => import('@/modules/ai-assistant/AiAssistantPageContainer'))
// 2026-09-25: Header / Footer editors (docs/header-footer-customization-audit-plan-2026-09-25.md)
const SiteHeaderPage     = lazy(() => import('@/modules/site-chrome/SiteHeaderPage'))
const SiteFooterPage     = lazy(() => import('@/modules/site-chrome/SiteFooterPage'))

const ImpersonatePage    = lazy(() => import('@/modules/auth/ImpersonatePage'))

export const router = createBrowserRouter([{
  // One error screen for every route below.
  errorElement: <RouteError />,
  children: [
  {
    path: '/',
    element: <Navigate to="/dashboard" replace />,
  },
  // ── Full-screen standalone routes (no DashboardLayout chrome) ──────────────
  { path: 'impersonate', element: <S><ImpersonatePage /></S> },
  {
    path: 'pages/:pageId/preview',
    element: <S><PagePreviewPage /></S>,
  },
  // 2FA gate: standalone (no dashboard calls), reached via HTTP 428 from the API — see lib/http/auth.ts handleTwoFactorRequired
  { path: 'two-factor', element: <S><TwoFactorGatePage /></S> },
  {
    element: <AuthLayout />,
    children: [
      { path: 'login',              element: <S><LoginPage /></S> },
      { path: 'register',           element: <S><RegisterPage /></S> },
      { path: 'forgot-password',    element: <S><ForgotPasswordPage /></S> },
      { path: 'reset-password',     element: <S><ResetPasswordPage /></S> },
      { path: 'email-verification', element: <S><EmailVerificationPage /></S> },
      { path: 'auth/callback',      element: <S><OAuthCallbackPage /></S> },
      // Supabase email confirmation links redirect to /auth/verify
      { path: 'auth/verify',        element: <S><EmailVerifiedPage /></S> },
    ],
  },
  {
    element: <DashboardLayout />,
    children: [
      { path: 'dashboard',         element: <S><DashboardPage /></S> },
      { path: 'notifications',     element: <S><NotificationsPage /></S> },

      // Stories
      { path: 'stories',           element: <S><StoriesPage /></S> },
      { path: 'stories/new',       element: <S><SimpleContentEditorPage /></S> },
      { path: 'stories/:id/edit',  element: <S><SimpleContentEditorPage /></S> },

      // Journal
      { path: 'journal',           element: <S><JournalPage /></S> },
      { path: 'journal/new',       element: <S><SimpleContentEditorPage /></S> },
      { path: 'journal/:id/edit',  element: <S><SimpleContentEditorPage /></S> },

      // Blog (independent from Stories — 2026-08-10)
      { path: 'blog',              element: <S><BlogPage /></S> },
      { path: 'blog/new',          element: <S><SimpleContentEditorPage /></S> },
      { path: 'blog/:id/edit',     element: <S><SimpleContentEditorPage /></S> },

      // Portfolio (independent from Stories — 2026-08-10)
      { path: 'portfolio',              element: <S><PortfolioPage /></S> },
      { path: 'portfolio/new',          element: <S><SimpleContentEditorPage /></S> },
      { path: 'portfolio/:id/edit',     element: <S><SimpleContentEditorPage /></S> },

      // News (independent from Journal — 2026-08-10)
      { path: 'news',                   element: <S><NewsPage /></S> },
      { path: 'news/new',               element: <S><SimpleContentEditorPage /></S> },
      { path: 'news/:id/edit',          element: <S><SimpleContentEditorPage /></S> },

      // Article (brand new independent module — 2026-08-10)
      { path: 'articles',               element: <S><ArticlePage /></S> },
      { path: 'articles/new',           element: <S><SimpleContentEditorPage /></S> },
      { path: 'articles/:id/edit',      element: <S><SimpleContentEditorPage /></S> },

      { path: 'gallery',           element: <S><GalleryPage /></S> },
      { path: 'gallery/new',       element: <S><SimpleContentEditorPage /></S> },
      { path: 'gallery/:id/edit',  element: <S><SimpleContentEditorPage /></S> },
      { path: 'media',             element: <S><MediaPage /></S> },

      // Destinations
      { path: 'destinations',               element: <S><DestinationsPage /></S> },
      { path: 'destinations/new',           element: <S><SimpleContentEditorPage /></S> },
      { path: 'destinations/:id/edit',      element: <S><SimpleContentEditorPage /></S> },

      // Brands
      { path: 'brands',                     element: <S><BrandsPage /></S> },
      { path: 'brands/new',                 element: <S><SimpleContentEditorPage /></S> },
      { path: 'brands/:id/edit',            element: <S><SimpleContentEditorPage /></S> },

      { path: 'team',              element: <S><TeamPage /></S> },
      {
        element: <S><SettingsTabs /></S>,
        children: [
          { path: 'settings',           element: <Navigate to="/settings/design" replace /> },
          { path: 'settings/design',    element: <S><SettingsPage section="design" /></S> },
          { path: 'settings/languages', element: <S><LanguagesPage /></S> },
          { path: 'settings/security',  element: <S><SecurityPage /><SettingsPage section="security" /></S> },
          { path: 'settings/activity',  element: <S><ActivityPage /></S> },
          { path: 'settings/organization', element: <Navigate to="/account/organization" replace /> },
        ],
      },
      { path: 'settings/localization',  element: <S><LabelsPage /></S> },
      { path: 'settings/billing',       element: <S><BillingHistoryPage /></S> },
      { path: 'settings/billing/invoices/:id', element: <S><InvoicePage /></S> },
      { path: 'settings/billing/addon-invoices/:id', element: <S><AddonInvoicePage /></S> },
      { path: 'account/:section?',       element: <S><AccountPage /></S> },
      { path: 'settings/website-connection', element: <S><WebsiteConnectionPage /></S> },
      { path: 'categories',        element: <S><CategoriesPage /></S> },
      { path: 'tags',              element: <S><TagsPage /></S> },
      { path: 'themes',            element: <S><ThemesPage /></S> },
      // Site Content was split into the blocks that show it (2026-12-15).
      { path: 'site-content',      element: <Navigate to="/pages" replace /> },
      { path: 'site-header',       element: <S><SiteHeaderPage /></S> },
      { path: 'site-footer',       element: <S><SiteFooterPage /></S> },
      // Pages (BlockEditorPage is kept — used here only)
      { path: 'pages',             element: <S><PagesPage /></S> },
      { path: 'pages/new',         element: <S><PagesNewPage /></S> },
      { path: 'pages/:pageId/edit', element: <S><BlockEditorPage /></S> },

      // Products
      { path: 'products',              element: <S><ProductsPage /></S> },
      // Products import from a spreadsheet (CSV or Excel) with variants. Other modules import on their own page.
      { path: 'products/mass-upload',  element: <S><MassUploadPage /></S> },
      { path: 'products/new',          element: <S><ProductWizardPage /></S> },
      { path: 'products/:id/edit',     element: <S><ProductWizardPage /></S> },

      // Collections
      { path: 'collections',           element: <S><CollectionsPage /></S> },
      { path: 'collections/new',       element: <S><SimpleContentEditorPage /></S> },
      { path: 'collections/:id/edit',  element: <S><SimpleContentEditorPage /></S> },

      { path: 'reviews',           element: <S><ReviewsPage /></S> },
      { path: 'faqs',              element: <S><FaqsPage /></S> },
      { path: 'faqs/new',          element: <S><FaqEditorPage /></S> },
      { path: 'faqs/:id/edit',     element: <S><FaqEditorPage /></S> },
      { path: 'team-members',          element: <S><TeamMembersPage /></S> },
      { path: 'team-members/new',      element: <S><TeamMemberEditorPage /></S> },
      { path: 'team-members/:id/edit', element: <S><TeamMemberEditorPage /></S> },
      { path: 'careers',               element: <S><CareersPage /></S> },
      { path: 'careers/new',           element: <S><JobEditorPage /></S> },
      { path: 'careers/:id/edit',      element: <S><JobEditorPage /></S> },
      { path: 'legal',             element: <S><LegalPage /></S> },
      { path: 'onboarding',          element: <S><OnboardingPage /></S> },
      { path: 'onboarding/generate', element: <S><GenerateContentPage /></S> },
      { path: 'onboarding/payment',  element: <S><PaymentPage /></S> },
      { path: 'organizations',     element: <Navigate to="/account/organization" replace /> },
      { path: 'addons',            element: <S><AddonsPage /></S> },

      // Services
      { path: 'services',          element: <S><ServicesPage /></S> },
      { path: 'services/new',      element: <S><SimpleContentEditorPage /></S> },
      { path: 'services/:id/edit', element: <S><SimpleContentEditorPage /></S> },

      { path: 'testimonials',      element: <S><TestimonialsPage /></S> },
      { path: 'pricing',           element: <S><PricingPage /></S> },
      { path: 'hero',              element: <S><HeroPage /></S> },
      { path: 'comments',          element: <S><CommentsPage /></S> },

      // Commerce + engagement
      { path: 'orders',            element: <S><OrdersPage /></S> },
      {
        path: 'pos',
        element: <S><PosShell /></S>,
        children: [
          { index: true,       element: <S><SellView /></S> },
          { path: 'history',   element: <S><HistoryView /></S> },
          { path: 'tables',      element: <S><TablesView /></S> },
          { path: 'settings',  element: <S><PosSettingsView /></S> },
        ],
      },
      { path: 'orders/:id',        element: <S><OrderDetailPage /></S> },
      { path: 'returns',           element: <S><ReturnsPage /></S> },
      { path: 'accounting',                   element: <S><AccountingPage /></S> },
      { path: 'freelanceflow',                element: <S><FreelanceFlowPage /></S> },
      { path: 'freelanceflow/projects/:id',  element: <S><FreelanceProjectPage /></S> },

      // Promotions (coupon/campaign/promo discount engine)
      { path: 'promotions',           element: <S><PromotionsPage /></S> },
      { path: 'promotions/new',       element: <S><PromotionFormPage /></S> },
      { path: 'promotions/:id/edit',  element: <S><PromotionFormPage /></S> },

      // Loyalty (points accounts, manual adjustments, earn rules + tiers)
      { path: 'loyalty/accounts',      element: <S><LoyaltyAccountsPage /></S> },
      { path: 'loyalty/accounts/:id',  element: <S><LoyaltyAccountDetailPage /></S> },
      { path: 'loyalty/settings',      element: <S><LoyaltySettingsPage /></S> },

      // Affiliate (partner onboarding, commission rates, payouts) — Add-ons
      // Marketplace audit, 2026-09-08
      { path: 'affiliate/partners',      element: <S><AffiliatePartnersPage /></S> },
      { path: 'affiliate/partners/:id',  element: <S><AffiliatePartnerDetailPage /></S> },

      { path: 'shipping-origins',  element: <S><ShippingOriginsPage /></S> },
      { path: 'newsletter',        element: <S><NewsletterPage /></S> },
      { path: 'messages',          element: <S><MessagesPage /></S> },
      { path: 'support',           element: <S><SupportPage /></S> },
      { path: 'chat',              element: <S><ChatPage /></S> },

      // Phase 5: New module pages
      { path: 'analytics',         element: <S><AnalyticsPage /></S> },
      { path: 'domains',           element: <S><DomainsPage /></S> },
      { path: 'deployments',       element: <S><DeploymentsPage /></S> },
      // The old CSV page: imports now live on each module page.
      { path: 'csv',               element: <Navigate to="/dashboard" replace /> },
      { path: 'ai-assistant',      element: <S><AiAssistantPage /></S> },

      // Campaigns + SEO
      { path: 'campaigns',         element: <S><CampaignsPage /></S> },
      { path: 'campaigns/new',     element: <S><SimpleContentEditorPage /></S> },
      { path: 'campaigns/:id/edit', element: <S><SimpleContentEditorPage /></S> },
      { path: 'seo',               element: <S><SeoPage /></S> },

      // 403 — navigated to by handleForbidden() in http/auth.ts
      { path: 'unauthorized',      element: <S><UnauthorizedPage /></S> },

      // 404 catch-all — must be last inside DashboardLayout children
      { path: '*',                 element: <S><NotFoundPage /></S> },
    ],
  },
  ],
}])
