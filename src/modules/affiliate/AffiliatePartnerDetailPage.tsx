// modules/affiliate/AffiliatePartnerDetailPage.tsx
//
// Tenant CMS affiliate partner detail — stats, an edit form (name/rate/
// status), a manual-payout recording form, and the partner's referral +
// payout history. Modeled on LoyaltyAccountDetailPage.tsx's detail-page-
// with-intervention-form-and-history-list shape.
//
// Data comes from affiliateService (apps/cms/src/services/affiliate.service.ts)
// -> GET/PATCH /api/v1/cms/affiliate/partners/:id, POST /api/v1/cms/affiliate/payouts
// (apps/backend/src/modules/affiliate/affiliate-admin.routes.ts).
//
// Route: /affiliate/partners/:id — see apps/cms/src/app/router.tsx.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2, Percent, Clock, Wallet, Pencil } from 'lucide-react'
import { Button } from '@litostudio/ui-cms'
import { affiliateService } from '@/services/affiliate.service'

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount)
}

export default function AffiliatePartnerDetailPage() {
  const { id = '' } = useParams<{ id: string }>()
  const qc = useQueryClient()

  const [editing, setEditing] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [rateInput, setRateInput] = useState('')
  const [statusInput, setStatusInput] = useState<'active' | 'inactive'>('active')
  const [editError, setEditError] = useState<string | null>(null)

  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutNote, setPayoutNote] = useState('')
  const [payoutError, setPayoutError] = useState<string | null>(null)
  const [payoutSuccess, setPayoutSuccess] = useState<string | null>(null)

  const partnerQuery = useQuery({
    queryKey: ['affiliate-partners', 'detail', id],
    queryFn: () => affiliateService.getPartner(id),
    enabled: !!id,
  })
  const partner = partnerQuery.data?.data

  const updateMutation = useMutation({
    mutationFn: () => affiliateService.updatePartner(id, {
      name: nameInput.trim() || null,
      commission_rate: Number(rateInput),
      status: statusInput,
    }),
    onSuccess: () => {
      setEditing(false)
      setEditError(null)
      void qc.invalidateQueries({ queryKey: ['affiliate-partners', 'detail', id] })
      void qc.invalidateQueries({ queryKey: ['affiliate-partners'] })
    },
    onError: (err: Error) => setEditError(err.message),
  })

  const payoutMutation = useMutation({
    mutationFn: () => affiliateService.createPayout({
      partner_id: id,
      amount: Number(payoutAmount),
      note: payoutNote.trim() || undefined,
    }),
    onSuccess: () => {
      setPayoutAmount('')
      setPayoutNote('')
      setPayoutError(null)
      setPayoutSuccess('Payout recorded.')
      void qc.invalidateQueries({ queryKey: ['affiliate-partners', 'detail', id] })
      void qc.invalidateQueries({ queryKey: ['affiliate-partners'] })
    },
    onError: (err: Error) => {
      setPayoutSuccess(null)
      setPayoutError(err.message)
    },
  })

  function startEditing() {
    if (!partner) return
    setNameInput(partner.name ?? '')
    setRateInput(String(partner.commission_rate))
    setStatusInput(partner.status)
    setEditError(null)
    setEditing(true)
  }

  const rate = Number(rateInput)
  const canSaveEdit = rateInput.trim() !== '' && rate >= 0 && rate <= 100 && !updateMutation.isPending

  const payoutAmountNum = Number(payoutAmount)
  const canSubmitPayout = payoutAmount.trim() !== '' && payoutAmountNum > 0 && !payoutMutation.isPending

  if (partnerQuery.isLoading) {
    return (
      <div className="p-8 flex items-center gap-2 text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading…
      </div>
    )
  }
  if (partnerQuery.error || !partner) {
    return (
      <div className="p-8">
        <Link to="/affiliate/partners" className="inline-flex items-center gap-1.5 font-body text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Affiliate Partners
        </Link>
        <div className="cms-card p-5 text-sm text-[var(--s-danger)]" role="alert">
          {partnerQuery.error instanceof Error ? partnerQuery.error.message : 'Affiliate partner not found'}
        </div>
      </div>
    )
  }

  const { stats, referrals, payouts } = partner

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div>
        <Link to="/affiliate/partners" className="inline-flex items-center gap-1.5 font-body text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] mb-3">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Affiliate Partners
        </Link>
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">{partner.name || partner.email}</h1>
            <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">
              {partner.email} · Code: ?aff={partner.code} · Joined {fmtDateTime(partner.created_at)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                partner.status === 'active' ? 'bg-[var(--s-success-soft,#e6f4ea)] text-[var(--s-success,#1a7f37)]' : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
              }`}
            >
              {partner.status}
            </span>
            <Button skin="cms" variant="secondary" size="sm" onClick={startEditing}>
              <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="cms-card p-4">
          <p className="text-[11px] text-[var(--text-muted)] mb-1">Commission rate</p>
          <p className="font-body text-lg font-semibold text-[var(--text-primary)]">{stats.commission_rate}%</p>
        </div>
        <div className="cms-card p-4">
          <p className="text-[11px] text-[var(--text-muted)] mb-1">Orders</p>
          <p className="font-body text-lg font-semibold text-[var(--text-primary)]">{stats.total_orders}</p>
        </div>
        <div className="cms-card p-4">
          <p className="text-[11px] text-[var(--text-muted)] mb-1">Earned (approved)</p>
          <p className="font-body text-sm font-semibold">{formatCurrency(stats.approved_commission)}</p>
        </div>
        <div className="cms-card p-4">
          <p className="text-[11px] text-[var(--text-muted)] mb-1">Balance due</p>
          <p className="font-body text-sm font-semibold text-[var(--lito-gold)]">{formatCurrency(stats.balance_due)}</p>
        </div>
      </div>
      {stats.pending_commission > 0 && (
        <p className="font-body text-xs text-[var(--text-muted)]">
          {formatCurrency(stats.pending_commission)} in commission is still pending payment confirmation on its order(s).
        </p>
      )}

      {editing && (
        <div className="cms-card p-5">
          <h3 className="font-body text-sm font-semibold mb-3.5">Edit partner</h3>
          {editError && (
            <div className="cms-card border-[var(--s-danger)] p-3 mb-3">
              <p className="font-body text-sm text-[var(--s-danger)]">{editError}</p>
            </div>
          )}
          <form
            className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
            onSubmit={(e) => { e.preventDefault(); if (canSaveEdit) updateMutation.mutate() }}
          >
            <div className="md:col-span-2">
              <label className="cms-label">Name</label>
              <input className="cms-input mt-1 w-full" type="text" value={nameInput} onChange={(e) => setNameInput(e.target.value)} />
            </div>
            <div>
              <label className="cms-label">Commission %</label>
              <input className="cms-input mt-1 w-full" type="number" min={0} max={100} step="0.01" value={rateInput} onChange={(e) => setRateInput(e.target.value)} />
              <p className="font-body text-xs text-[var(--text-muted)] mt-1">Only affects future orders — past commission is unchanged.</p>
            </div>
            <div>
              <label className="cms-label">Status</label>
              <select className="cms-input mt-1 w-full" value={statusInput} onChange={(e) => setStatusInput(e.target.value as 'active' | 'inactive')}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="md:col-span-4 flex justify-end gap-2 pt-1">
              <Button skin="cms" variant="secondary" size="sm" type="button" onClick={() => setEditing(false)}>Cancel</Button>
              <Button skin="cms" type="submit" size="sm" disabled={!canSaveEdit}>{updateMutation.isPending ? 'Saving…' : 'Save changes'}</Button>
            </div>
          </form>
        </div>
      )}

      <div className="grid gap-5 grid-cols-1 md:grid-cols-2">
        {/* Record payout form */}
        <div className="cms-card p-5">
          <h3 className="font-body text-sm font-semibold mb-3.5 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[var(--text-muted)]" /> Record a payout
          </h3>
          <p className="font-body text-xs text-[var(--text-muted)] mb-3">
            Reporting only — this does not move money. Record what you already paid this partner outside the system (bank transfer, cash, etc).
          </p>

          {payoutError && (
            <div className="cms-card border-[var(--s-danger)] p-3 mb-3">
              <p className="font-body text-sm text-[var(--s-danger)]">{payoutError}</p>
            </div>
          )}
          {payoutSuccess && (
            <div className="cms-card border-[var(--s-success)] p-3 mb-3">
              <p className="font-body text-sm text-[var(--s-success)]">{payoutSuccess}</p>
            </div>
          )}

          <form
            className="space-y-3"
            onSubmit={(e) => { e.preventDefault(); if (canSubmitPayout) payoutMutation.mutate() }}
          >
            <div>
              <label className="cms-label">Amount (Rp) <span className="text-[var(--s-danger)]">*</span></label>
              <input
                className="cms-input mt-1 w-full"
                type="number"
                min={0}
                step="1"
                placeholder={`Balance due: ${stats.balance_due}`}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="cms-label">Note</label>
              <input
                className="cms-input mt-1 w-full"
                type="text"
                placeholder="e.g. Bank transfer ref #1234"
                value={payoutNote}
                onChange={(e) => setPayoutNote(e.target.value)}
              />
            </div>
            <div className="flex justify-end pt-1">
              <Button skin="cms" type="submit" size="sm" disabled={!canSubmitPayout}>
                {payoutMutation.isPending ? 'Recording…' : 'Record payout'}
              </Button>
            </div>
          </form>

          {payouts.length > 0 && (
            <div className="mt-4 pt-4 border-t border-[var(--border-subtle)] flex flex-col gap-2 max-h-[200px] overflow-y-auto pr-1">
              {payouts.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-sm">
                  <span className="font-body text-[var(--text-muted)]">{fmtDateTime(p.paid_at)}{p.note ? ` · ${p.note}` : ''}</span>
                  <span className="font-body font-semibold">{formatCurrency(p.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Referral / attributed-order history */}
        <div className="cms-card p-5">
          <h3 className="font-body text-sm font-semibold mb-3.5 flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--text-muted)]" /> Attributed orders
          </h3>
          {referrals.length === 0 ? (
            <p className="text-[12px] text-[var(--text-muted)]">No attributed orders yet.</p>
          ) : (
            <div className="flex flex-col gap-3 max-h-[420px] overflow-y-auto pr-1">
              {referrals.map((r) => (
                <div key={r.id} className="flex items-start gap-3 text-sm">
                  <Percent className="w-4 h-4 mt-0.5 text-[var(--text-muted)] shrink-0" />
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium">{r.referred_email}</span>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          r.status === 'approved' ? 'bg-[var(--s-success-soft,#e6f4ea)] text-[var(--s-success,#1a7f37)]'
                          : r.status === 'rejected' ? 'bg-[var(--s-danger-soft,#fbe9e9)] text-[var(--s-danger)]'
                          : 'bg-[var(--surface-2)] text-[var(--text-muted)]'
                        }`}
                      >
                        {r.status}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">{fmtDateTime(r.created_at)}</span>
                    </div>
                    <p className="text-[12px] text-[var(--text-muted)] mt-1">
                      Order {formatCurrency(r.order_amount)} · Commission {formatCurrency(r.commission_amount)} ({r.commission_rate_applied}%)
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
