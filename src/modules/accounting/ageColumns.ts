// The ageing table shared by Receivables and Payables.
import type { DataTableColumn } from '@litostudio/ui-cms'
import { formatIdr } from '@/lib/utils'
import type { AgeBucket } from '@/services/accounting.service'

export const AGE_COLUMNS: DataTableColumn<AgeBucket>[] = [
  { key: 'label', header: 'Age' },
  { key: 'count', header: 'Items', className: 'text-right', headerClass: 'text-right' },
  { key: 'amount', header: 'Amount', className: 'text-right whitespace-nowrap', headerClass: 'text-right', render: (b) => formatIdr(b.amount) },
]
