// apps/cms/src/modules/orders/OrdersReportsPanel.tsx
//
// Reports tab embedded directly in the existing Orders CMS page (2026-07-26
// instruction: reports live inside each module's own page, not as a new
// top-level menu item — see OrdersPageView.tsx's tab wiring). Self-contained
// (owns its own react-query fetch + filter state) so it can be dropped into
// OrdersPageView without threading state through OrdersPageContainer.
//
// Five reports, matching order-reports.routes.ts on the backend exactly —
// see that file's header comment for which are [SIAP] vs out of scope.
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { Button, FormField, Select, useWebsiteStore, useToast, getErrorMessage } from '@litostudio/ui-cms'
import { ordersService } from '@/services/content.service'
import { ReportTable } from '@/components/organisms/ReportTable'

type ReportId = 'sales' | 'payments' | 'returns' | 'discounts' | 'warehouse'

const REPORT_OPTIONS: { value: ReportId; label: string }[] = [
  { value: 'sales', label: 'Sales (daily / monthly)' },
  { value: 'payments', label: 'Payment reconciliation' },
  { value: 'returns', label: 'Returns & refunds' },
  { value: 'discounts', label: 'Discounts & promotions' },
  { value: 'warehouse', label: 'Warehouse (packing & manifest)' },
]

export function OrdersReportsPanel() {
  const { activeSite } = useWebsiteStore()
  const toast = useToast()
  const [reportId, setReportId] = useState<ReportId>('sales')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day')
  const [warehouseView, setWarehouseView] = useState<'packing' | 'manifest'>('packing')
  const [downloading, setDownloading] = useState(false)

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    if (activeSite?.id) p.site_id = activeSite.id
    if (fromDate) p.from_date = fromDate
    if (toDate) p.to_date = toDate
    if (reportId === 'sales') p.group_by = groupBy
    if (reportId === 'warehouse') p.view = warehouseView
    return p
  }, [activeSite?.id, fromDate, toDate, reportId, groupBy, warehouseView])

  const { data, isLoading, error } = useQuery({
    queryKey: ['orders-report', reportId, params],
    queryFn: () => ordersService.getReport(reportId, params),
    enabled: !!activeSite,
    staleTime: 60 * 1000,
  })

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await ordersService.downloadReport(reportId, params, `laporan-orders-${reportId}.xlsx`)
    }
    catch (err) {
      toast.show({ message: 'Could not download the report', description: getErrorMessage(err), variant: 'error' })
    }
    finally {
      setDownloading(false)
    }
  }

  const showDateFilter = reportId !== 'warehouse'

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-3 flex-wrap">
        <Select
          className="w-64"
          value={reportId}
          onChange={(v) => setReportId(v as ReportId)}
          options={REPORT_OPTIONS}
        />
        {reportId === 'sales' && (
          <Select
            className="w-36"
            value={groupBy}
            onChange={(v) => setGroupBy(v as 'day' | 'month')}
            options={[{ value: 'day', label: 'Per day' }, { value: 'month', label: 'Per month' }]}
          />
        )}
        {reportId === 'warehouse' && (
          <Select
            className="w-56"
            value={warehouseView}
            onChange={(v) => setWarehouseView(v as 'packing' | 'manifest')}
            options={[{ value: 'packing', label: 'Packing list' }, { value: 'manifest', label: 'Shipping manifest' }]}
          />
        )}
        {showDateFilter && (
          <>
            <FormField label="From" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-40" />
            <FormField label="To" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-40" />
          </>
        )}
        <Button
          skin="cms" variant="secondary" size="sm"
          leftIcon={<Download className="w-3.5 h-3.5" />}
          onClick={handleDownload} loading={downloading} disabled={!activeSite}
        >
          Download Excel
        </Button>
      </div>

      {error && <p className="font-body text-sm text-[var(--s-danger)]">Could not load the report.</p>}

      <ReportTable data={data} isLoading={isLoading} />
    </div>
  )
}
