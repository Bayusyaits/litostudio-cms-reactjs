// Table for the generic report endpoints (orders and products Reports tabs): the shared DataTable inside a card,
// numbers right-aligned, calendar days in the house date format, and the totals underneath.
import { useMemo } from 'react'
import { BarChart3 } from 'lucide-react'
import { DataTable, formatDateTime, type DataTableColumn } from '@litostudio/ui-cms'
import type { ReportResult } from '@/types/reports.types'

type Row = Record<string, unknown> & { __row?: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/
const NUMBER = new Intl.NumberFormat('id-ID')

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'number') return NUMBER.format(value)
  if (typeof value === 'string' && DAY.test(value)) return formatDateTime(value)
  return String(value)
}

export function ReportTable({ data, isLoading }: { data?: ReportResult; isLoading: boolean }) {
  const columns = useMemo<DataTableColumn<Row>[]>(() => (data?.columns ?? []).map((c) => {
    const numeric = typeof data?.rows.find((r) => r[c.key] != null)?.[c.key] === 'number'
    return {
      key: c.key,
      header: c.label,
      render: (row) => formatCell(row[c.key]),
      className: numeric ? 'text-right tabular-nums whitespace-nowrap' : 'whitespace-nowrap',
      headerClass: numeric ? 'text-right' : undefined,
    }
  }), [data])

  const rows = useMemo(() => (data?.rows ?? []).map((r, i) => ({ ...r, __row: String(i) })), [data])
  const summary = data?.summary && Object.keys(data.summary).length > 0 ? Object.entries(data.summary) : []
  return (
    <div className="cms-card overflow-hidden">
      <div className="overflow-x-auto">
        <DataTable
          data={rows}
          columns={columns}
          keyField="__row"
          loading={isLoading}
          emptyTitle="No data for these filters"
          emptyDescription="Change the report or the dates to see results"
          emptyIcon={<BarChart3 />}
        />
      </div>
      {summary.length > 0 && (
        <div className="px-4 py-3 border-t border-[var(--lito-border)] flex gap-6 flex-wrap">
          {summary.map(([label, value]) => (
            <div key={label}>
              <div className="font-body text-[11px] text-[var(--text-muted)]">{label}</div>
              <div className="font-body text-sm font-medium text-[var(--text-primary)]">{String(value)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
