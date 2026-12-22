// Support: tickets from your shoppers (you answer) and your own requests to Lito Studio.
// Backend: apps/backend/src/modules/support. Live updates arrive through useRealtime (ticket.created / ticket.replied).
import { useDeferredValue, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Inbox, LifeBuoy, Plus, Search, X } from 'lucide-react'
import { Button, DataTable, SearchInput, StatusBadge, getErrorMessage, type DataTableColumn as Column } from '@litostudio/ui-cms'
import { formatRelative } from '@/lib/utils'
import { supportService, type StatusFilter, type SupportChannel, type Ticket } from '@/services/support.service'
import { TicketDrawer } from './TicketDrawer'
import { NewRequestDrawer } from './NewRequestDrawer'
import { humanize, waitingOn } from './format'

const LIMIT = 20
const TABS: { key: SupportChannel; label: string; hint: string }[] = [
  { key: 'storefront', label: 'Customer tickets', hint: 'Questions from shoppers on your website.' },
  { key: 'platform', label: 'My requests', hint: 'Your requests to Lito Studio support.' },
]

export default function SupportPage() {
  const [channel, setChannel] = useState<SupportChannel>('storefront')
  const [status, setStatus] = useState<StatusFilter>('opened')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [composing, setComposing] = useState(false)
  const q = useDeferredValue(search)

  const list = useQuery({
    queryKey: ['support', 'tickets', channel, status, q, page],
    queryFn: () => supportService.list({ channel, status, search: q || undefined, limit: LIMIT, offset: page * LIMIT }),
    staleTime: 30_000,
  })
  const counts = useQuery({ queryKey: ['support', 'counts', channel], queryFn: () => supportService.counts(channel), staleTime: 30_000 })

  const columns: Column<Ticket>[] = [
    { key: 'number', header: 'Ticket', width: '150px', render: (t) => <span className="font-body text-sm font-medium">{t.number}</span> },
    { key: 'subject', header: 'Subject', render: (t) => (
      <div>
        <p className="font-body text-sm font-medium truncate max-w-[360px]">{t.subject}</p>
        <p className="font-body text-xs text-[var(--text-muted)]">{channel === 'storefront' ? (t.reporter_name ?? t.reporter_email) : waitingOn(t, channel)}</p>
      </div>
    ) },
    { key: 'category', header: 'Category', width: '170px', render: (t) => <span className="font-body text-xs text-[var(--text-muted)]">{humanize(t.category_slug)}</span> },
    { key: 'priority', header: 'Priority', width: '100px', render: (t) => <span className="font-body text-xs">{humanize(t.priority)}</span> },
    { key: 'status', header: 'Status', width: '110px', render: (t) => <StatusBadge skin="cms" status={t.status} /> },
    { key: 'activity', header: 'Last activity', width: '120px', render: (t) => <span className="font-body text-xs text-[var(--text-muted)]">{formatRelative(t.last_reply_at ?? t.created_at)}</span> },
    { key: 'open', header: '', width: '80px', render: (t) => <Button skin="cms" variant="ghost" size="sm" onClick={() => setOpenId(t.id)}>Open</Button> },
  ]

  const total = list.data?.total ?? 0
  const from = total === 0 ? 0 : page * LIMIT + 1
  const to = Math.min(total, (page + 1) * LIMIT)
  const switchChannel = (c: SupportChannel) => { setChannel(c); setPage(0); setStatus('opened'); setSearch('') }

  return (
    <div className="p-6 space-y-5 overflow-y-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">Support</h1>
          <p className="font-body text-sm text-[var(--text-muted)] mt-0.5">{TABS.find((t) => t.key === channel)!.hint}</p>
        </div>
        <Button skin="cms" onClick={() => setComposing(true)}><Plus className="w-4 h-4 mr-1" aria-hidden />Contact Lito Studio</Button>
      </div>

      <div role="tablist" aria-label="Ticket type" className="flex gap-1 border-b border-[rgba(217,210,199,0.6)]">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={channel === t.key} type="button" onClick={() => switchChannel(t.key)}
            className={`px-3 py-2 font-body text-sm -mb-px border-b-2 ${channel === t.key ? 'border-[var(--lito-teal)] font-semibold' : 'border-transparent text-[var(--text-muted)]'}`}>
            <LifeBuoy className="w-3.5 h-3.5 inline mr-1.5" aria-hidden />{t.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div role="group" aria-label="Status" className="inline-flex rounded-lg bg-[rgba(217,210,199,0.25)] p-1">
          {(['opened', 'closed'] as const).map((s) => (
            <button key={s} type="button" aria-pressed={status === s} onClick={() => { setStatus(s); setPage(0) }}
              className={`px-3 py-1 font-body text-sm rounded-md ${status === s ? 'bg-white shadow-sm font-medium' : 'text-[var(--text-muted)]'}`}>
              {s === 'opened' ? 'Opened' : 'Closed'} ({counts.data?.[s] ?? 0})
            </button>
          ))}
        </div>
        <SearchInput skin="cms" icon={<Search className="w-3.5 h-3.5" />} clearIcon={<X className="w-3.5 h-3.5" />} value={search}
          onChange={(v) => { setSearch(v); setPage(0) }} placeholder="Search by subject, number or email…" className="w-72" />
      </div>

      {list.isError && <p role="alert" className="font-body text-sm text-[var(--cms-danger)]">{getErrorMessage(list.error)}</p>}
      <div className="cms-card overflow-hidden">
        <DataTable data={list.data?.rows ?? []} columns={columns} keyField="id" loading={list.isLoading}
          emptyTitle={channel === 'storefront' ? 'No customer tickets' : 'No requests yet'}
          emptyDescription={channel === 'storefront' ? 'When a shopper writes to you from your website, it appears here.' : 'Use “Contact Lito Studio” if you need help.'}
          emptyIcon={<Inbox />} />
        <div className="flex items-center justify-between px-4 py-3 border-t border-[rgba(217,210,199,0.6)]">
          <span className="font-body text-xs text-[var(--text-muted)]">Showing result {from}-{to} of {total} entries</span>
          <div className="flex gap-2">
            <Button skin="cms" variant="ghost" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button skin="cms" variant="ghost" size="sm" disabled={to >= total} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </div>

      <TicketDrawer id={openId} channel={channel} onClose={() => setOpenId(null)} />
      <NewRequestDrawer open={composing} onClose={() => { setComposing(false); setChannel('platform'); setStatus('opened'); setPage(0) }} />
    </div>
  )
}
