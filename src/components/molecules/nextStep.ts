// The header's one main action walks a new workspace forward: Onboarding → New Page → New Article → New Product.

export interface NextStep {
  label: string
  to: string
}

const STEPS = {
  onboarding: { label: 'Onboarding', to: '/onboarding' },
  page: { label: 'New Page', to: '/pages/new' },
  article: { label: 'New Article', to: '/articles/new' },
  product: { label: 'New Product', to: '/products/new' },
} satisfies Record<string, NextStep>

export function nextStep(state: {
  hasWebsite: boolean
  hasPage: boolean
  hasArticle: boolean
  /** True when the plan does not include products (Free): the flow stays on articles. */
  productsLocked: boolean
}): NextStep {
  if (!state.hasWebsite) return STEPS.onboarding
  if (!state.hasPage) return STEPS.page
  if (!state.hasArticle || state.productsLocked) return STEPS.article
  return STEPS.product
}
