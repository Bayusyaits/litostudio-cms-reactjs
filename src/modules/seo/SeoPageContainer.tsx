import { useState, useCallback, useEffect } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { seoService } from '@/services/content.service'
import { useWebsiteStore } from '@litostudio/ui-cms'
import { getErrorMessage } from '@litostudio/ui-cms'
import { SeoPageView } from './SeoPageView'
import { useOrgLocales } from '@/hooks/useOrgLocales'
import type { SeoSaveRequest } from '@/types/content.types'

/** Site-wide SEO only. A page's own SEO is edited in Pages → edit page. */
export default function SeoPageContainer() {
  const { activeSite } = useWebsiteStore()
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [serverError, setServerError] = useState<string | null>(null)

  // 2026-08-11 (Phase 6): was hardcoded `locale: 'id'` at both read and
  // write time (confirmed via direct read — genuinely per-locale content,
  // e.g. a different meta_description per language, with zero switcher
  // before this fix). Same self-correcting default as the content editors.
  const { primaryLocale, isLoading: localesLoading } = useOrgLocales()
  const [locale, setLocale] = useState('id')
  const [localeTouched, setLocaleTouched] = useState(false)
  useEffect(() => {
    if (!localeTouched && !localesLoading && primaryLocale) setLocale(primaryLocale)
  }, [localeTouched, localesLoading, primaryLocale])
  const handleLocaleChange = useCallback((next: string) => {
    setLocale(next)
    setLocaleTouched(true)
  }, [])

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['seo', activeSite?.id, 'site', locale],
    queryFn:  () => seoService.get(activeSite!.id, 'site', locale),
    enabled:  !!activeSite,
    staleTime: 5 * 60 * 1000,
  })

  const saveMutation = useMutation({
    mutationFn: (payload: SeoSaveRequest) => seoService.save(activeSite!.id, payload),
    onMutate: () => {
      setSaveStatus('saving')
      setServerError(null)
    },
    onSuccess: () => {
      setSaveStatus('saved')
      refetch()
      setTimeout(() => setSaveStatus('idle'), 2500)
    },
    onError: (err) => {
      setSaveStatus('error')
      setServerError(getErrorMessage(err))
    },
  })

  const handleSave = useCallback((values: SeoSaveRequest) => {
    saveMutation.mutate({ ...values, page_type: 'site', locale })
  }, [saveMutation, locale])

  return (
    <SeoPageView
      data={data ?? {}}
      isLoading={isLoading}
      saveStatus={saveStatus}
      serverError={serverError}
      onSave={handleSave}
      locale={locale}
      onLocaleChange={handleLocaleChange}
      siteDomain={activeSite?.domain ?? null}
    />
  )
}
