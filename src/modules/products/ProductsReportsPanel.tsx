// apps/cms/src/modules/products/ProductsReportsPanel.tsx
//
// Reports tab embedded directly in the existing Products CMS page — same
// pattern and rationale as OrdersReportsPanel.tsx (see that file's header).
// Three reports, matching product-reports.routes.ts on the backend exactly.
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { Button, FormField, Select, useWebsiteStore, useToast, getErrorMessage } from '@litostudio/ui-cms'
import { productsService } from '@/services/content.service'
import { ReportTable } from '@/components/organisms/ReportTable'

type ReportId = 'by-category' | 'bestsellers' | 'stock'

const REPORT_OPTIONS: { value: ReportId; label: string }[] = [
  { value: 'by-category', label: 'Products by category' },
  { value: 'bestsellers', label: 'Bestsellers' },
  { value: 'stock', label: 'Stock per SKU (stock-take prep)' },
]

export function ProductsReportsPanel() {
  const { activeSite } = useWebsiteStore()
  const toast = useToast()
  const [reportId, setReportId] = useState<ReportId>('by-category')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [downloading, setDownloading] = useState(false)

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    if (activeSite?.id) p.site_id = activeSite.id
    if (reportId === 'bestsellers') {
      if (fromDate) p.from_date = fromDate
      if (toDate) p.to_date = toDate
    }
    return p
  }, [activeSite?.id, fromDate, toDate, reportId])

  const { data, isLoading, error } = useQuery({
    queryKey: ['products-report', reportId, params],
    queryFn: () => productsService.getReport(reportId, params),
    enabled: !!activeSite,
    staleTime: 60 * 1000,
  })

  const handleDownload = async () => {
    setDownloading(true)
    try {
      await productsService.downloadReport(reportId, params, `laporan-produk-${reportId}.xlsx`)
    }
    catch (err) {
      toast.show({ message: 'Could not download the report', description: getErrorMessage(err), variant: 'error' })
    }
    finally {
      setDownloading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end gap-3 flex-wrap">
        <Select
          className="w-72"
          value={reportId}
          onChange={(v) => setReportId(v as ReportId)}
          options={REPORT_OPTIONS}
        />
        {reportId === 'bestsellers' && (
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

      {reportId === 'by-category' && (
        <p className="font-body text-xs text-[var(--text-muted)]">
          Values use the selling price of active products, not accounting inventory value (products have no cost-price column here).
        </p>
      )}

      {error && <p className="font-body text-sm text-[var(--s-danger)]">Could not load the report.</p>}

      <ReportTable data={data} isLoading={isLoading} />
    </div>
  )
}
