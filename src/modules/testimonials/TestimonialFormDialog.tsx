import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FormField, TextAreaField, Switch, getErrorMessage, useToast } from '@litostudio/ui-cms'
import { FormDialog } from '@/components/molecules/FormDialog'
import { SelectField } from '@/components/molecules/SelectField'
import { testimonialsService } from '@/services/content.service'
import type { Testimonial } from '@/types/content.types'
import type { ContentStatus } from '@litostudio/ui-cms'

export function TestimonialFormDialog({ item, siteId, onClose }: { item?: Testimonial; siteId: string; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState(item?.author_name ?? '')
  const [title, setTitle] = useState(item?.author_title ?? '')
  const [company, setCompany] = useState(item?.author_company ?? '')
  const [body, setBody] = useState(item?.body ?? '')
  const [rating, setRating] = useState(item?.rating ?? 5)
  const [sortOrder, setSortOrder] = useState(item?.sort_order ?? 0)
  const [status, setStatus] = useState<ContentStatus>(item?.status ?? 'draft')
  const [featured, setFeatured] = useState(item?.is_featured ?? false)

  const save = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !body.trim()) throw new Error('Enter the person’s name and what they said')
      const fields = {
        feedback_type: 'testimonial' as const,
        author_name: name.trim(), author_title: title.trim(), author_company: company.trim(), body: body.trim(),
        rating, sort_order: sortOrder, status, is_featured: featured,
      }
      if (item) await testimonialsService.update(item.id, fields)
      else await testimonialsService.create({ ...fields, site_id: siteId })
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['testimonials'] })
      toast.show({ message: item ? 'Testimonial saved' : 'Testimonial added', variant: 'success' })
      onClose()
    },
    onError: (err) => toast.show({ message: 'Could not save testimonial', description: getErrorMessage(err), variant: 'error' }),
  })

  return (
    <FormDialog title={item ? 'Edit testimonial' : 'New testimonial'} saving={save.isPending} saveLabel={item ? 'Save changes' : 'Add testimonial'} onClose={onClose} onSubmit={() => save.mutate()}>
      <FormField label="Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sari Wijaya" maxLength={100} />
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Job title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Bride" maxLength={100} />
        <FormField label="Company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Optional" maxLength={100} />
      </div>
      <TextAreaField label="What they said" required value={body} onChange={(e) => setBody(e.target.value)} rows={4} maxLength={2000} />
      <div className="grid grid-cols-3 gap-3">
        <SelectField label="Rating" value={String(rating)} onChange={(v) => setRating(Number(v))}
          options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: '★'.repeat(n) }))} />
        <FormField label="Sort order" placeholder="0" type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} />
        <SelectField label="Status" value={status} onChange={(v) => setStatus(v as ContentStatus)}
          options={[{ value: 'draft', label: 'Draft (hidden)' }, { value: 'active', label: 'Published' }, { value: 'archived', label: 'Archived' }]} />
      </div>
      <div className="flex items-center justify-between">
        <span className="font-body text-sm text-[var(--text-primary)]">Featured</span>
        <Switch checked={featured} onChange={setFeatured} />
      </div>
    </FormDialog>
  )
}
