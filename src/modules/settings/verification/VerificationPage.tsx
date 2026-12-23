// Account > Organization — verify the business and the signed-in owner. A super admin reviews each request;
// approved ones get a check mark and are then locked: only a super admin can reopen them.
import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, FormField, Select, getErrorMessage, mediaService, useToast } from '@litostudio/ui-cms'
import { countryOptions } from './countries'
import { useVerification } from '@/hooks/useVerification'
import { verificationService, type VerificationKind, type VerificationView } from '@/services/verification.service'
import { useAuthStore } from '@/stores/auth.store'
import { VerifiedBadge } from './VerifiedBadge'

interface Field { key: string; label: string; placeholder: string; hint?: string; type?: string; options?: { value: string; label: string }[]; doc?: boolean }

const COUNTRIES = countryOptions()
const opt = (...p: [string, string][]) => p.map(([value, label]) => ({ value, label }))

/** Fields change with the country, because each country asks for different numbers. */
function businessFields(v: Record<string, string>): Field[] {
  const id = (v.country ?? '') === 'ID'
  const intl = !!v.country && !id
  return [
    { key: 'country', label: 'Country of registration', placeholder: 'Select country', options: COUNTRIES },
    { key: 'legal_name', label: 'Legal business name', placeholder: id ? 'e.g. PT Lito Studio Indonesia' : 'e.g. Lito Studio Pte Ltd' },
    { key: 'business_type', label: 'Business type', placeholder: 'Select', options: id
      ? opt(['individual', 'Individual / sole proprietor'], ['ud', 'UD'], ['cv', 'CV'], ['pt', 'PT'], ['yayasan', 'Foundation (Yayasan)'], ['other', 'Other'])
      : opt(['sole_proprietor', 'Sole proprietor'], ['partnership', 'Partnership'], ['llc', 'LLC / Ltd'], ['corporation', 'Corporation'], ['nonprofit', 'Non-profit'], ['other', 'Other']) },
    ...(id ? [
      { key: 'nib', label: 'NIB', placeholder: 'e.g. 1234567890123', hint: '13 digits, from OSS' },
      { key: 'npwp', label: 'NPWP', placeholder: 'e.g. 01.234.567.8-901.000', hint: '15 or 16 digits' },
    ] : intl ? [
      { key: 'registration_number', label: 'Company registration number', placeholder: 'e.g. 201912345K' },
      { key: 'tax_id', label: 'Tax ID (VAT / GST / EIN)', placeholder: 'e.g. M9-1234567-X' },
    ] : []),
    { key: 'document_url', label: id ? 'NIB certificate' : 'Company registration certificate', placeholder: 'Paste a Google Drive link, or upload', doc: true },
    { key: 'tax_document_url', label: id ? 'NPWP card' : 'Tax registration certificate', placeholder: 'Paste a Google Drive link, or upload', doc: true },
    { key: 'address', label: 'Business address', placeholder: 'e.g. Jl. Merdeka No. 1' },
    { key: 'city', label: 'City', placeholder: 'e.g. Bandung' },
    { key: 'province', label: id ? 'Province' : 'State / region', placeholder: id ? 'e.g. Jawa Barat' : 'e.g. Central Region' },
    { key: 'postal_code', label: 'Postal code', placeholder: id ? 'e.g. 40111 (5 digits)' : 'e.g. 048616' },
    { key: 'phone', label: 'Business phone', placeholder: id ? 'e.g. 0812 3456 7890' : 'e.g. +65 6123 4567', type: 'tel', hint: id ? undefined : 'With the country code' },
    { key: 'bank_name', label: 'Bank', placeholder: 'e.g. BCA' },
    { key: 'bank_account_holder', label: 'Account holder name', placeholder: 'Same as the business name' },
    { key: 'bank_account_number', label: id ? 'Account number' : 'Account number / IBAN', placeholder: id ? 'e.g. 1234567890' : 'e.g. SG12DBSS12345678' },
    ...(intl ? [{ key: 'bank_swift', label: 'SWIFT / BIC', placeholder: 'e.g. DBSSSGSG', hint: '8 or 11 characters' }] : []),
  ]
}

function identityFields(v: Record<string, string>): Field[] {
  const id = (v.nationality ?? '') === 'ID'
  const doc = v.document_type ?? ''
  return [
    { key: 'nationality', label: 'Nationality', placeholder: 'Select country', options: COUNTRIES },
    { key: 'document_type', label: 'Identity document', placeholder: 'Select', options: id
      ? opt(['ktp', 'KTP (e-KTP)'], ['passport', 'Passport'])
      : opt(['passport', 'Passport'], ['kitas', 'KITAS (limited stay permit)'], ['kitap', 'KITAP (permanent stay permit)']) },
    { key: 'document_number', label: doc === 'ktp' ? 'NIK' : doc === 'passport' ? 'Passport number' : doc ? 'Permit number' : 'Document number',
      placeholder: doc === 'ktp' ? 'e.g. 3273013101900001' : doc === 'passport' ? 'e.g. K1234567A' : 'e.g. 2C11AB0123-X', hint: doc === 'ktp' ? '16 digits, must match your date of birth' : undefined },
    ...(doc && doc !== 'ktp' ? [{ key: 'document_expiry', label: 'Expiry date', placeholder: 'e.g. 2030-12-31', hint: 'YYYY-MM-DD' }] : []),
    { key: 'document_url', label: doc === 'ktp' ? 'Photo of your KTP' : doc === 'passport' ? 'Photo of your passport' : doc ? 'Photo of your permit' : 'Photo of the document', placeholder: 'Paste a Google Drive link, or upload', doc: true },
    { key: 'full_name', label: doc === 'ktp' ? 'Full name (as on KTP)' : 'Full name (as on the document)', placeholder: 'e.g. Bayu Syaits' },
    { key: 'birth_date', label: 'Date of birth', placeholder: 'e.g. 1990-01-31', hint: 'YYYY-MM-DD' },
    { key: 'phone', label: 'Mobile phone', placeholder: id ? 'e.g. 081234567890' : 'e.g. +65 9123 4567', type: 'tel', hint: id ? undefined : 'With the country code' },
  ]
}

const DOC_TYPES = ['application/pdf', 'image/png', 'image/jpeg']
const DOC_MAX = 5 * 1024 * 1024

/** A link to the document (Drive, Dropbox, OneDrive) or the file itself, uploaded here. PDF, PNG or JPEG up to 5 MB. */
function DocField({ field, value, onChange }: { field: Field; value: string; onChange: (v: string) => void }) {
  const toast = useToast()
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (file?: File) => {
    if (!file) return
    if (!DOC_TYPES.includes(file.type)) { toast.show({ message: 'Use a PDF, PNG or JPEG file', variant: 'error' }); return }
    if (file.size > DOC_MAX) { toast.show({ message: 'The file is larger than 5 MB', variant: 'error' }); return }
    setBusy(true)
    try {
      const media = await mediaService.upload(file, { folder: 'verification-docs', source_module: 'general' })
      onChange(media.cdn_url ?? media.file_url)
    } catch (e) { toast.show({ message: 'Could not upload', description: getErrorMessage(e), variant: 'error' }) } finally { setBusy(false); if (ref.current) ref.current.value = '' }
  }
  return (
    <div className="sm:col-span-2">
      <div className="flex items-end gap-2">
        <div className="flex-1 min-w-0">
          <FormField label={field.label} required type="url" placeholder={field.placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
        </div>
        <input ref={ref} type="file" accept={DOC_TYPES.join(',')} className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <Button skin="cms" variant="secondary" type="button" loading={busy} onClick={() => ref.current?.click()}>Upload file</Button>
      </div>
      <p className="font-body text-xs text-[var(--text-muted)] mt-1 mb-0">Paste a shared link (Google Drive, Dropbox, OneDrive; anyone with the link can view) or upload a PDF, PNG or JPEG up to 5 MB. Only the platform team can open it.</p>
    </div>
  )
}

const STATE_TEXT = {
  pending: 'Waiting for review. A super admin checks it, usually within 1-2 business days.',
  verified: 'Verified by the platform team. These details are locked; to change them, ask a platform admin to reopen them.',
  rejected: 'Not approved. Fix the details below and send again.',
} as const

function Card({ kind, title, intro, fieldsFor, view, canEdit }: { kind: VerificationKind; title: string; intro: string; fieldsFor: (v: Record<string, string>) => Field[]; view: VerificationView | null; canEdit: boolean }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [values, setValues] = useState<Record<string, string>>({})
  const [editing, setEditing] = useState(false)
  const verified = !!view?.verified_at
  const pending = view?.status === 'pending'
  const open = !pending && !verified && canEdit && (editing || !view)
  const send = useMutation({
    // Only what the form shows: a field from another country's form must not be sent.
    mutationFn: () => verificationService.submit(kind, Object.fromEntries(fieldsFor(values).map((f) => [f.key, (values[f.key] ?? '').trim()]))),
    onSuccess: () => { toast.show({ message: 'Sent for review', variant: 'success' }); setEditing(false); void qc.invalidateQueries({ queryKey: ['verification'] }) },
    onError: (e) => toast.show({ message: 'Could not send', description: getErrorMessage(e), variant: 'error' }),
  })
  // A different country has different business types and documents, so those choices start again.
  const set = (k: string, v: string) => setValues((p) => (k === 'country' || k === 'nationality' ? { ...p, [k]: v, business_type: '', document_type: '', document_number: '', document_expiry: '' } : { ...p, [k]: v }))
  const fields = fieldsFor(open ? values : view?.data ?? {})
  const missing = fields.some((f) => !(values[f.key] ?? '').trim())

  return (
    <section className="cms-card p-5 mb-5">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)] m-0">{title}</h2>
        {verified && <VerifiedBadge label="Verified" size={18} />}
      </div>
      <p className="font-body text-sm text-[var(--text-muted)] mt-1 mb-3">{intro}</p>
      {view && (
        <p className={`font-body text-sm mb-3 ${view.status === 'rejected' ? 'text-[var(--s-danger)]' : 'text-[var(--text-secondary,var(--text-muted))]'}`} role="status">
          {verified && view.status !== 'pending' ? STATE_TEXT.verified : STATE_TEXT[view.status]}
          {view.status === 'rejected' && view.reject_reason ? ` Reason: ${view.reject_reason}` : ''}
        </p>
      )}
      {view?.data && !open && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 mb-3">
          {fields.map((f) => (
            <div key={f.key}>
              <dt className="font-body text-[11px] uppercase tracking-wide text-[var(--text-muted)]">{f.label}</dt>
              <dd className="font-body text-sm text-[var(--text-primary)] m-0">{f.options?.find((o) => o.value === view.data?.[f.key])?.label ?? (f.doc && view.data?.[f.key] ? `Provided (${view.data[f.key]})` : view.data?.[f.key]) ?? '-'}</dd>
            </div>
          ))}
        </dl>
      )}
      {open ? (
        <form className="grid grid-cols-1 sm:grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); if (!missing) send.mutate() }}>
          {fields.map((f) => f.doc ? (
            <DocField key={f.key} field={f} value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} />
          ) : f.options ? (
            <div key={f.key}>
              <span className="cms-label">{f.label}<span className="text-[var(--s-danger)] ml-0.5">*</span></span>
              <Select value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} options={f.options} placeholder={f.placeholder} aria-label={f.label} />
            </div>
          ) : (
            <FormField key={f.key} label={f.label} required type={f.type} placeholder={f.placeholder} hint={f.hint} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
          ))}
          <div className="sm:col-span-2 flex gap-2">
            <Button skin="cms" type="submit" loading={send.isPending} disabled={missing}>Send for review</Button>
            {view && <Button skin="cms" variant="ghost" type="button" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </form>
      ) : !pending && canEdit && view ? (
        verified ? null : <Button skin="cms" variant="secondary" onClick={() => { setValues({}); setEditing(true) }}>Edit and send again</Button>
      ) : !canEdit && !view ? <p className="font-body text-sm text-[var(--text-muted)] m-0">Only an owner or admin can verify the business.</p> : null}
    </section>
  )
}

export function VerificationCards() {
  const { data } = useVerification()
  const role = useAuthStore((s) => s.user?.org_role)
  return (
    <>
      <Card kind="business" title="Business" intro="Details marketplaces ask for before a seller is trusted. Indonesian companies give NIB and NPWP; others give a company registration number and tax ID. Required for the website connection, custom domains and deployments."
        fieldsFor={businessFields} view={data?.business ?? null} canEdit={role === 'owner' || role === 'admin'} />
      <Card kind="identity" title="Your identity" intro="KTP for Indonesian citizens; passport, KITAS or KITAP for everyone else. Numbers are checked against your country's format, stored encrypted, and only the last 4 digits are shown here."
        fieldsFor={identityFields} view={data?.identity ?? null} canEdit />
    </>
  )
}
