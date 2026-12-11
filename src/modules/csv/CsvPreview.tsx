// What an import would do: either the rows that are not valid, or the list to confirm.
export interface CsvPreviewData {
  columns: string[]
  rows: Array<{ row: number; action: 'add' | 'update' | 'skip'; values: Record<string, string> }>
  errors: Array<{ row: number; message: string }>
}

const ACTION = { add: 'New', update: 'Update', skip: 'Skip (exists)' } as const

export function CsvPreview({ data }: { data: CsvPreviewData }) {
  if (data.errors.length > 0) {
    return (
      <div role="alert" className="p-3 rounded-[var(--radius-sm)] border border-[var(--s-danger)]">
        <p className="font-medium text-[var(--s-danger)]">
          The file is rejected: {data.errors.length} row{data.errors.length > 1 ? 's are' : ' is'} not valid. Fix the file and choose it again.
        </p>
        <ul className="mt-2 space-y-0.5 max-h-52 overflow-y-auto text-xs">
          {data.errors.map((e, i) => <li key={i}>Row {e.row}: {e.message}</li>)}
        </ul>
      </div>
    )
  }
  // Columns nobody filled in only make the list wider.
  const columns = data.columns.filter((c) => data.rows.some((r) => r.values[c]))
  return (
    <div className="max-h-64 overflow-auto rounded-[var(--radius-sm)] border border-[var(--lito-border)]">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-[var(--cms-card-bg)]">
          <tr>
            {['Row', 'Action', ...columns].map((c) => <th key={c} className="px-2 py-1.5 text-left font-semibold whitespace-nowrap">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.row} className={`border-t border-[var(--lito-border)] ${r.action === 'skip' ? 'opacity-50' : ''}`}>
              <td className="px-2 py-1">{r.row}</td>
              <td className="px-2 py-1 whitespace-nowrap">{ACTION[r.action]}</td>
              {columns.map((c) => <td key={c} className="px-2 py-1 max-w-[220px] truncate" title={r.values[c]}>{r.values[c]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
