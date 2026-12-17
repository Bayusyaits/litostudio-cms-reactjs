/**
 * PaymentPage — /onboarding/payment — the LAST onboarding step for paid plans.
 *
 * Free workspaces never see this (they are active immediately). For a paid plan the owner pays by
 *   • virtual account (gateway page, confirmed automatically), or
 *   • bank transfer to our account (upload proof → a super admin verifies it manually).
 * Handles every end state: pending, awaiting verification, paid, expired, cancelled, failed, rejected.
 * The workspace stays usable on Free until the payment is confirmed.
 */
import { formatIdr } from '@/lib/utils'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Clock, Copy, CreditCard, Landmark, Loader2, XCircle, Upload, ArrowRight } from 'lucide-react'
import { Button, Input, getErrorMessage, mediaService, orgService, planPaymentService, uploadFile, useToast } from '@litostudio/ui-cms'
import { ordersService } from '@/services/content.service'
import type { PlanPayment, PlanPaymentMethod } from '@litostudio/ui-cms'


function useCountdown(iso: string | undefined) {
  const [left, setLeft] = useState(() => (iso ? new Date(iso).getTime() - Date.now() : 0))
  useEffect(() => {
    if (!iso) return
    const tick = () => setLeft(new Date(iso).getTime() - Date.now())
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [iso])
  const s = Math.max(0, Math.floor(left / 1000))
  return { expired: left <= 0, text: `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` }
}

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const toast = useToast()
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-[var(--lito-border)] last:border-0">
      <div>
        <div className="font-body text-[11px] text-[var(--text-muted)]">{label}</div>
        <div className={`text-sm font-semibold text-[var(--text-primary)] ${mono ? 'font-mono' : 'font-body'}`}>{value}</div>
      </div>
      <button type="button" aria-label={`Copy ${label}`} className="p-2 rounded-md hover:bg-[var(--cms-surface-3)]"
        onClick={() => { void navigator.clipboard?.writeText(label === 'Amount' ? value.replace(/\D/g, '') : value); toast.show({ message: `${label} copied`, variant: 'success' }) }}>
        <Copy className="w-4 h-4 text-[var(--text-muted)]" />
      </button>
    </div>
  )
}

function Notice({ tone, icon, title, children }: { tone: 'ok' | 'warn' | 'bad' | 'info'; icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  const c = { ok: 'bg-green-50 border-green-200 text-green-800', warn: 'bg-amber-50 border-amber-200 text-amber-800', bad: 'bg-red-50 border-red-200 text-red-700', info: 'bg-blue-50 border-blue-200 text-blue-800' }[tone]
  return (
    <div className={`rounded-xl border p-4 ${c}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <div className="flex items-center gap-2 font-body text-sm font-semibold">{icon}{title}</div>
      {children && <div className="mt-1 font-body text-xs">{children}</div>}
    </div>
  )
}

function ProofForm({ payment, onDone }: { payment: PlanPayment; onDone: () => void }) {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const banks = useQuery({ queryKey: ['banks'], queryFn: () => ordersService.banks(), staleTime: Infinity })
  const [file, setFile] = useState<File | null>(null)
  const [sender, setSender] = useState('')
  const [bank, setBank] = useState('')
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [note, setNote] = useState('')

  const submit = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Upload your transfer receipt first')
      const type = file.type || 'application/octet-stream'
      const pre = await mediaService.presign({ filename: file.name, content_type: type, size_bytes: file.size, folder: 'payment-proofs' })
      await uploadFile(pre.upload_url, file, type)
      const media = await mediaService.confirm({ key: pre.key, cdn_url: pre.cdn_url, filename: file.name, mime_type: type, size_bytes: file.size, folder: 'payment-proofs', source_module: 'general' })
      return planPaymentService.submitProof(payment.id, {
        proof_url: media?.cdn_url ?? pre.cdn_url, sender_name: sender, sender_bank: bank,
        transferred_at: new Date(`${date}T12:00:00`).toISOString(), ...(note.trim() ? { note: note.trim() } : {}),
      })
    },
    onSuccess: () => { toast.show({ message: 'Proof submitted', description: 'We will verify your payment shortly.', variant: 'success' }); onDone() },
    onError: (e) => toast.show({ message: 'Could not submit proof', description: getErrorMessage(e), variant: 'error' }),
  })
  const valid = !!file && sender.trim().length >= 2 && bank.trim().length >= 2 && !!date

  return (
    <div className="space-y-3">
      <h3 className="font-body text-sm font-semibold text-[var(--text-primary)]">After you transfer, send proof</h3>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      <Button skin="cms" variant="secondary" leftIcon={<Upload className="w-4 h-4" />} onClick={() => fileRef.current?.click()}>
        {file ? file.name : 'Upload receipt (JPG, PNG, PDF)'}
      </Button>
      <Input placeholder="Sender account name" value={sender} onChange={(e) => setSender(e.target.value)} />
      <Input placeholder="Sender bank (e.g. BCA)" list="sender-banks" value={bank} onChange={(e) => setBank(e.target.value)} />
      <datalist id="sender-banks">{banks.data?.map((b) => <option key={b.code} value={b.short_name || b.name} />)}</datalist>
      <Input type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
      <Input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      <Button skin="cms" className="w-full" disabled={!valid || submit.isPending} onClick={() => submit.mutate()}>
        {submit.isPending ? 'Submitting…' : 'I have transferred — submit proof'}
      </Button>
    </div>
  )
}

export default function PaymentPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const [searchParams] = useSearchParams()
  const wantedPlan = searchParams.get('plan') // upgrade / renewal entry from the billing banner
  const [picked, setMethod] = useState<PlanPaymentMethod>('va')
  const [period, setPeriod] = useState<'monthly' | 'yearly'>('monthly')

  const stateQ = useQuery({
    queryKey: ['plan-payment', 'state'],
    queryFn: planPaymentService.getState,
    // Poll while money is in flight so a gateway confirmation / admin verification shows up by itself.
    refetchInterval: (q) => {
      const st = q.state.data?.payment?.status
      return st === 'pending' || st === 'awaiting_verification' ? 5000 : false
    },
  })
  const configQ = useQuery({ queryKey: ['plan-payment', 'config'], queryFn: planPaymentService.getConfig, staleTime: 5 * 60_000 })
  const plansQ = useQuery({ queryKey: ['billing', 'plans'], queryFn: orgService.getPlans, staleTime: 5 * 60_000 })

  // Without the gateway the virtual-account card is disabled, so bank transfer is the choice.
  const method: PlanPaymentMethod = configQ.data && !configQ.data.methods[picked] ? 'bank_transfer' : picked
  const state = stateQ.data
  const payment = state?.payment ?? null
  const planKey = wantedPlan ?? state?.requested_plan ?? payment?.plan_key ?? ''
  const needsPayment = !!state && (state.requires_payment || (!!wantedPlan && wantedPlan !== state.plan))
  const plan = plansQ.data?.find((p) => p.key === planKey)
  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: ['plan-payment'] }),
    qc.invalidateQueries({ queryKey: ['subscription'] }),
    qc.invalidateQueries({ queryKey: ['notifications'] }),
  ])

  const create = useMutation({
    mutationFn: () => planPaymentService.create({ plan_key: planKey, billing_period: period, method }),
    onSuccess: (p) => { refresh(); if (p.method === 'va' && p.gateway_payment_url) window.open(p.gateway_payment_url, '_blank', 'noopener') },
    onError: (e) => toast.show({ message: 'Could not start payment', description: getErrorMessage(e), variant: 'error' }),
  })
  const cancel = useMutation({
    mutationFn: (id: string) => planPaymentService.cancel(id),
    onSuccess: () => { toast.show({ message: 'Payment cancelled', variant: 'info' }); refresh() },
    onError: (e) => toast.show({ message: 'Could not cancel', description: getErrorMessage(e), variant: 'error' }),
  })

  const live = payment && (payment.status === 'pending' || payment.status === 'awaiting_verification')
  const countdown = useCountdown(payment?.status === 'pending' ? payment.expires_at : undefined)
  const toDashboard = () => navigate('/dashboard', { replace: true })

  const price = period === 'yearly' ? plan?.price_yearly : plan?.price_monthly
  const taxInfo = configQ.data?.tax ?? { rate: 0, label: '' }
  const tax = price ? Math.round(price * taxInfo.rate) : 0
  const total = price ? price + tax : 0
  const showPicker = !live && payment?.status !== 'paid'
  const alreadyActive = !!state && !needsPayment && (!payment || payment.status === 'paid')

  return (
    <div className="flex-1 min-h-0 h-full overflow-y-auto bg-[var(--cms-main-bg)] px-4 py-12 flex">
      <div className="w-full max-w-xl m-auto">
        <div className="cms-card p-8 space-y-6">
          <div className="space-y-1">
            <p className="font-body text-[11px] uppercase tracking-wide text-[var(--lito-gold-deep)]">Final step</p>
            <h1 className="font-display text-2xl font-semibold text-[var(--text-primary)]">Activate your {plan?.name ?? 'paid'} plan</h1>
            <p className="font-body text-sm text-[var(--text-muted)]">Your workspace is ready and runs on Free until payment is confirmed.</p>
          </div>

          {stateQ.isLoading && <div className="flex items-center justify-center py-8 text-[var(--text-muted)]" role="status"><Loader2 className="w-5 h-5 animate-spin mr-2" />Loading…</div>}
          {stateQ.error && <Notice tone="bad" icon={<XCircle className="w-4 h-4" />} title="Could not load payment status">{getErrorMessage(stateQ.error)}</Notice>}

          {(payment?.status === 'paid' || alreadyActive) && (
            <>
              <Notice tone="ok" icon={<CheckCircle2 className="w-4 h-4" />} title="Payment confirmed — plan is active">
                {state?.plan_expires_at ? `Active until ${new Date(state.plan_expires_at).toLocaleDateString('id-ID', { dateStyle: 'long' })}.` : 'Enjoy your new features.'}
              </Notice>
              <Button skin="cms" className="w-full" rightIcon={<ArrowRight className="w-4 h-4" />} onClick={toDashboard}>Go to dashboard</Button>
            </>
          )}

          {payment?.status === 'awaiting_verification' && (
            <Notice tone="info" icon={<Clock className="w-4 h-4" />} title="Waiting for verification">
              We received your proof for {formatIdr(payment.amount_total)}. A team member will confirm it, usually within one business day. This page updates automatically — you can safely continue to the dashboard meanwhile.
            </Notice>
          )}

          {payment?.status === 'pending' && payment.method === 'va' && (
            <div className="space-y-3">
              <Notice tone="warn" icon={<Clock className="w-4 h-4" />} title={countdown.expired ? 'This payment has expired' : `Pay within ${countdown.text}`}>
                {formatIdr(payment.amount_total)} · virtual account. Confirmed automatically after you pay.
              </Notice>
              {!countdown.expired && payment.gateway_payment_url && (
                <Button skin="cms" className="w-full" leftIcon={<CreditCard className="w-4 h-4" />} onClick={() => window.open(payment.gateway_payment_url!, '_blank', 'noopener')}>Open payment page</Button>
              )}
            </div>
          )}

          {payment?.status === 'pending' && payment.method === 'bank_transfer' && (
            <div className="space-y-4">
              <Notice tone="warn" icon={<Clock className="w-4 h-4" />} title={countdown.expired ? 'This payment has expired' : `Transfer within ${countdown.text}`}>
                Transfer the <strong>exact amount</strong> below (the last digits identify your payment).
              </Notice>
              {configQ.data?.bank_account && (
                <div className="rounded-xl border border-[var(--lito-border)] px-4">
                  <CopyRow label="Bank" value={configQ.data.bank_account.bank_name} mono={false} />
                  <CopyRow label="Account number" value={configQ.data.bank_account.account_number} />
                  <CopyRow label="Account name" value={configQ.data.bank_account.account_name} mono={false} />
                  <CopyRow label="Amount" value={formatIdr(payment.amount_total)} />
                </div>
              )}
              {!countdown.expired && <ProofForm payment={payment} onDone={refresh} />}
            </div>
          )}

          {live && payment.status === 'pending' && (
            <button type="button" className="font-body text-xs text-[var(--text-muted)] underline" disabled={cancel.isPending} onClick={() => cancel.mutate(payment.id)}>
              Cancel this payment
            </button>
          )}

          {payment && ['expired', 'cancelled', 'failed', 'rejected'].includes(payment.status) && (
            <Notice tone="bad" icon={<XCircle className="w-4 h-4" />} title={{ expired: 'Payment expired', cancelled: 'Payment cancelled', failed: 'Payment failed', rejected: 'Payment could not be verified' }[payment.status as 'expired']}>
              {payment.status === 'rejected' && payment.reject_reason ? `${payment.reject_reason} ` : ''}
              Nothing was charged to your plan. Start a new payment below, or continue on Free and upgrade later.
            </Notice>
          )}

          {showPicker && needsPayment && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Billing period">
                {(['monthly', 'yearly'] as const).map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}
                    className={['p-3 rounded-xl border-2 text-left', period === p ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10' : 'border-[var(--lito-border)]'].join(' ')}>
                    <div className="font-body text-xs text-[var(--text-muted)] capitalize">{p}</div>
                    <div className="font-display text-base font-semibold text-[var(--text-primary)]">{plan ? (p === 'yearly' ? (plan.price_yearly ? formatIdr(plan.price_yearly) : '—') : formatIdr(plan.price_monthly)) : '…'}</div>
                    {taxInfo.rate > 0 && <div className="font-body text-[10px] text-[var(--text-muted)]">excl. {taxInfo.label}</div>}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payment method">
                <button type="button" role="radio" aria-checked={method === 'va'} disabled={configQ.data ? !configQ.data.methods.va : false} onClick={() => setMethod('va')}
                  className={['p-3 rounded-xl border-2 text-left disabled:opacity-40', method === 'va' ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10' : 'border-[var(--lito-border)]'].join(' ')}>
                  <CreditCard className="w-4 h-4 mb-1 text-[var(--lito-teal)]" />
                  <div className="font-body text-sm font-semibold">Virtual account</div>
                  <div className="font-body text-[11px] text-[var(--text-muted)]">Instant, automatic</div>
                </button>
                <button type="button" role="radio" aria-checked={method === 'bank_transfer'} disabled={configQ.data ? !configQ.data.methods.bank_transfer : false} onClick={() => setMethod('bank_transfer')}
                  className={['p-3 rounded-xl border-2 text-left disabled:opacity-40', method === 'bank_transfer' ? 'border-[var(--lito-teal)] bg-[var(--lito-teal)]/10' : 'border-[var(--lito-border)]'].join(' ')}>
                  <Landmark className="w-4 h-4 mb-1 text-[var(--lito-teal)]" />
                  <div className="font-body text-sm font-semibold">Bank transfer</div>
                  <div className="font-body text-[11px] text-[var(--text-muted)]">Verified by our team</div>
                </button>
              </div>
              {configQ.data && !configQ.data.methods.va && !configQ.data.methods.bank_transfer && (
                <Notice tone="warn" icon={<Clock className="w-4 h-4" />} title="Online payment is not available yet">Continue on Free for now — you can upgrade from Billing once it is.</Notice>
              )}

              {!!price && (
                <dl className="rounded-xl border border-[var(--lito-border)] px-4 py-3 font-body text-sm space-y-1">
                  <div className="flex justify-between"><dt className="text-[var(--text-muted)]">{plan?.name} plan · {period}</dt><dd>{formatIdr(price)}</dd></div>
                  {tax > 0 && <div className="flex justify-between"><dt className="text-[var(--text-muted)]">{taxInfo.label}</dt><dd>{formatIdr(tax)}</dd></div>}
                  <div className="flex justify-between font-semibold border-t border-[var(--lito-border)] pt-1"><dt>Total</dt><dd>{formatIdr(total)}</dd></div>
                  <p className="text-[11px] text-[var(--text-muted)] m-0">Add-ons included in the plan are covered. Bank transfers add a small unique code to the total.</p>
                </dl>
              )}

              <Button skin="cms" className="w-full" disabled={!price || create.isPending || (configQ.data ? !configQ.data.methods[method] : true)} onClick={() => create.mutate()}>
                {create.isPending ? 'Starting…' : price ? `Pay ${formatIdr(total)}` : 'Pay'}
              </Button>
            </div>
          )}

          {!(payment?.status === 'paid' || alreadyActive) && (
            <button type="button" className="block mx-auto font-body text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]" onClick={toDashboard}>
              Continue on Free for now
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
