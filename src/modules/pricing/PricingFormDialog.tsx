import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FormField, TextAreaField, Switch, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { FormDialog } from '@/components/molecules/FormDialog'
import { SelectField } from '@/components/molecules/SelectField'
import { LocaleSwitcher } from '@/components/molecules/LocaleSwitcher'
import { useOrgLocales } from '@/hooks/useOrgLocales'
import { pricingService } from '@/services/content.service'
import type { PricingPackage, PricingTranslation } from '@/types/content.types'
import type { ContentStatus } from '@litostudio/ui-cms'

type Text = { title: string; description: string; badge: string; cta_label: string; features: string }

function textOf(t?: PricingTranslation): Text {
  return {
    title: t?.title ?? '', description: t?.description ?? '', badge: t?.badge ?? '',
    cta_label: t?.cta_label ?? '', features: (t?.features ?? []).join('\n'),
  }
}

const amount = (v: string) => (v.trim() === '' ? null : Number(v))

export function PricingFormDialog({ item, siteId, onClose }: { item?: PricingPackage; siteId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { primaryLocale } = useOrgLocales()
  const [pickedLocale, setPickedLocale] = useState<string>()
  const locale = pickedLocale ?? primaryLocale
  // Text typed so far, per language; a language not touched yet shows what is saved.
  const [drafts, setDrafts] = useState<Record<string, Text>>({})
  const text = drafts[locale] ?? textOf(item?.translations.find((t) => t.locale === locale))
  const setText = (patch: Partial<Text>) => setDrafts((d) => ({ ...d, [locale]: { ...text, ...patch } }))

  const [price, setPrice] = useState(String(item?.price ?? ''))
  const [priceMax, setPriceMax] = useState(String(item?.price_max ?? ''))
  const [currency, setCurrency] = useState(item?.currency ?? 'IDR')
  const [period, setPeriod] = useState(item?.billing_period ?? '')
  const [sortOrder, setSortOrder] = useState(item?.sort_order ?? 0)
  const [status, setStatus] = useState<ContentStatus>(item?.status ?? 'draft')
  const [featured, setFeatured] = useState(item?.is_featured ?? false)
  const [popular, setPopular] = useState(item?.is_popular ?? false)

  const toTranslation = (code: string, t: Text): PricingTranslation => ({
    locale: code,
    title: t.title.trim(),
    description: t.description.trim() || null,
    badge: t.badge.trim() || null,
    cta_label: t.cta_label.trim() || null,
    features: t.features.split('\n').map((f) => f.trim()).filter(Boolean),
  })

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
        price: amount(price), price_max: amount(priceMax), currency,
        billing_period: period.trim() || null, sort_order: sortOrder,
        status, is_featured: featured, is_popular: popular,
      }
      // Every language that was edited and has a name; the one on screen first.
      const edited = Object.entries({ [locale]: text, ...drafts }).filter(([, t]) => t.title.trim()).map(([code, t]) => toTranslation(code, t))
      const [first, ...others] = edited
      if (!first) throw new Error('Enter a package name')
      let id = item?.id
      if (id) await pricingService.update(id, { ...fields, translation: first })
      else id = (await pricingService.create({ ...fields, site_id: siteId, translation: first })).id
      for (const translation of others) await pricingService.update(id, { translation })
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pricing'] })
      toast.show({ message: item ? 'Package saved' : 'Package added', variant: 'success' })
      onClose()
    },
    onError: (err) => toast.show({ message: 'Could not save package', description: getErrorMessage(err), variant: 'error' }),
  })

  return (
    <FormDialog title={item ? 'Edit package' : 'New package'} saving={save.isPending} saveLabel={item ? 'Save changes' : 'Add package'} onClose={onClose} onSubmit={() => save.mutate()}>
      <LocaleSwitcher value={locale} onChange={setPickedLocale} />
      <FormField label="Package name" required value={text.title} onChange={(e) => setText({ title: e.target.value })} placeholder="e.g. Wedding Basic" maxLength={120} />
      <TextAreaField label="Description" value={text.description} onChange={(e) => setText({ description: e.target.value })} rows={2} maxLength={500} />
      <TextAreaField label="Features" hint="One feature per line" value={text.features} onChange={(e) => setText({ features: e.target.value })} rows={5} placeholder={'4 hours of shooting\n100 edited photos'} />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Badge" value={text.badge} onChange={(e) => setText({ badge: e.target.value })} placeholder="e.g. Best value" maxLength={40} />
        <FormField label="Button text" value={text.cta_label} onChange={(e) => setText({ cta_label: e.target.value })} placeholder="e.g. Book now" maxLength={60} />
        <FormField label="Price" type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="1500000" />
        <FormField label="Maximum price" type="number" min={0} value={priceMax} onChange={(e) => setPriceMax(e.target.value)} placeholder="Optional" />
        <SelectField label="Currency" value={currency} onChange={setCurrency}
          options={[...new Set([currency, 'IDR', 'USD', 'SGD', 'EUR'])].map((c) => ({ value: c, label: c }))} />
        <FormField label="Billing period" value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="e.g. per session" maxLength={40} />
        <FormField label="Sort order" placeholder="0" type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
        <SelectField label="Status" value={status} onChange={(v) => setStatus(v as ContentStatus)}
          options={[{ value: 'draft', label: 'Draft (hidden)' }, { value: 'active', label: 'Published' }, { value: 'archived', label: 'Archived' }]} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex h-9 items-center justify-between rounded-[var(--radius-sm)] border border-[var(--lito-border)] px-3">
          <span className="font-body text-sm text-[var(--text-primary)]">Featured</span>
          <Switch checked={featured} onChange={setFeatured} />
        </div>
        <div className="flex h-9 items-center justify-between rounded-[var(--radius-sm)] border border-[var(--lito-border)] px-3">
          <span className="font-body text-sm text-[var(--text-primary)]">Popular</span>
          <Switch checked={popular} onChange={setPopular} />
        </div>
      </div>
    </FormDialog>
  )
}
