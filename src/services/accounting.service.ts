// Client for apps/backend/src/modules/accounting/accounting.cms.routes.ts.
// The server computes every figure (see accounting.logic.ts for the definitions); this only fetches and downloads.
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type AcctType = 'product' | 'digital' | 'service' | 'package' | 'project' | 'other'
export type Settlement = 'received' | 'unpaid' | 'void'

export interface TypeBreakdown { type: AcctType; orders: number; quantity: number; amount: number }
export interface AccountingTotals {
  orders: number; total_sales: number; income_received: number; paid_orders: number
  unpaid_amount: number; unpaid_orders: number; refunds: number; net_income: number
  by_type: TypeBreakdown[]; adjustments: number
  by_channel: Array<{ channel: string; orders: number; amount: number }>
}
export type Period = 'today' | 'yesterday' | 'week' | 'month' | 'quarter' | 'year'
/** The period the server resolved (Asia/Jakarta), and the one of the same length right before it. */
export interface AccountingRange { from_date: string; to_date: string; previous_from: string; previous_to: string }
export interface PreviousTotals { orders: number; income_received: number; avg_sale: number; items_sold: number; refunds: number }
export interface TrendPoint { key: string; amount: number; orders: number }
export interface TopProduct { name: string; type: AcctType; quantity: number; amount: number }
export interface AccountingSummary extends AccountingTotals, AccountingRange {
  items_sold: number; avg_sale: number
  previous_orders: number; orders_delta: number; previous: PreviousTotals
  trend: { unit: 'day' | 'month'; points: TrendPoint[] }
  top_products: TopProduct[]
  truncated: boolean
}
export interface ProfitLoss extends AccountingRange {
  gross_sales: number; discounts: number; refunds: number; net_sales: number
  cogs: number; gross_profit: number; cost_coverage_pct: number | null
  tax_collected: number; shipping_collected: number
  expenses: number; expenses_by_category: Array<{ category: string; amount: number }>
  estimated_profit: number; margin_pct: number | null
  previous: { net_sales: number; expenses: number; estimated_profit: number }
  truncated: boolean
}
export interface Quality extends AccountingRange {
  returns: { total: number; open: number; completed: number; rejected: number; cancelled: number; top_reasons: Array<{ reason: string; count: number }> }
  return_rate: number | null
  refund_rate: number | null
  complaints: { total: number; open: number; resolved: number; avg_resolution_days: number | null; amount_disputed: number }
  warranty_claims: { total: number; open: number }
  previous: { return_rate: number | null; refund_rate: number | null; complaints: number; warranty_claims: number }
  truncated: boolean
}
export interface CashPoint { key: string; money_in: number; refunds: number; expenses: number; net: number }
export interface CashFlow extends AccountingRange {
  unit: 'day' | 'month'; points: CashPoint[]
  money_in: number; refunds: number; expenses: number; net: number
  previous: { money_in: number; out: number; net: number }
  truncated: boolean
}
export interface AgeBucket { key: string; label: string; count: number; amount: number }
export interface Receivables {
  as_of: string; total: number; count: number; buckets: AgeBucket[]
  oldest: Array<{ id: string; date: string; days: number; total: number; invoice: string; customer: string; channel: string }>
  truncated: boolean
}
export type BillStatus = 'open' | 'overdue' | 'paid'
export interface Bill {
  id: string; site_id: string | null; vendor: string; bill_number: string | null; category: string; amount: number
  bill_date: string; due_date: string; notes: string | null; paid_on: string | null; paid_method: PaymentMethod | null; expense_id: string | null
  /** Decided by the server from the due date and today (Asia/Jakarta). */
  status: BillStatus; days_overdue: number
}
export type BillInput = Pick<Bill, 'vendor' | 'bill_number' | 'category' | 'amount' | 'bill_date' | 'due_date' | 'notes' | 'site_id'>
export interface BillList { rows: Bill[]; total: number; page: number; page_size: number }
export interface PayablesSummary {
  as_of: string; open_total: number; open_count: number; overdue_total: number; overdue_count: number
  due_soon_total: number; due_soon_count: number; buckets: AgeBucket[]; truncated: boolean
}
export type PaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'e_wallet' | 'other'
export interface Expense {
  id: string; site_id: string | null; category: string; amount: number; expense_date: string
  payment_method: PaymentMethod; vendor: string | null; notes: string | null; receipt_url: string | null
}
export type ExpenseInput = Omit<Expense, 'id'>
export interface ExpenseList { rows: Expense[]; total: number; page: number; page_size: number; total_amount: number }
/** A preset, or explicit dates: what every accounting request is scoped by. */
export type RangeParams = { period: Period } | { from_date: string; to_date: string }
export interface AccountingRow {
  id: string; date: string; invoice: string; customer: string
  type: AcctType | 'mixed'; items: string
  channel: string; payment_status: string; settlement: Settlement
  subtotal: number; discount: number; tax: number; shipping: number; total: number; refunded: number; net: number
}
export interface AccountingList {
  rows: AccountingRow[]; total: number; page: number; page_size: number
  from_date: string; to_date: string; totals: AccountingTotals; truncated: boolean
  /** Whoever asked for this list: named on the exported file. */
  exported_by?: { name: string; staff_number: string | null }
  /** The letterhead of the PDF; only sent with the full download (all=true). */
  issuer?: { name: string; address: string | null; phone: string | null; email: string | null; logo_url: string | null }
}
export interface AccountingFilters {
  period?: Period; from_date?: string; to_date?: string; type?: string; payment?: string; channel?: string; store_id?: string; q?: string
}

const clean = (o: object): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '' && v !== false) out[k] = String(v)
  return out
}
const BASE = '/api/v1/cms/accounting'

export const accountingService = {
  async getSummary(range: RangeParams): Promise<AccountingSummary> {
    return (await http.get<ApiResponse<AccountingSummary>>(`${BASE}/summary`, { params: range })).data
  },
  async getProfitLoss(range: RangeParams): Promise<ProfitLoss> {
    return (await http.get<ApiResponse<ProfitLoss>>(`${BASE}/profit-loss`, { params: range })).data
  },
  async getQuality(range: RangeParams): Promise<Quality> {
    return (await http.get<ApiResponse<Quality>>(`${BASE}/quality`, { params: range })).data
  },
  async getCashFlow(range: RangeParams): Promise<CashFlow> {
    return (await http.get<ApiResponse<CashFlow>>(`${BASE}/cash-flow`, { params: range })).data
  },
  async getReceivables(): Promise<Receivables> {
    return (await http.get<ApiResponse<Receivables>>(`${BASE}/receivables`)).data
  },
  async getPayablesSummary(): Promise<PayablesSummary> {
    return (await http.get<ApiResponse<PayablesSummary>>(`${BASE}/payables/summary`)).data
  },
  async getBills(f: { status?: BillStatus; q?: string; page: number; page_size: number }): Promise<BillList> {
    return (await http.get<ApiResponse<BillList>>(`${BASE}/payables`, { params: clean(f) })).data
  },
  async createBill(input: BillInput): Promise<Bill> {
    return (await http.post<ApiResponse<Bill>>(`${BASE}/payables`, input)).data
  },
  async updateBill(id: string, input: Partial<BillInput>): Promise<Bill> {
    return (await http.patch<ApiResponse<Bill>>(`${BASE}/payables/${id}`, input)).data
  },
  async payBill(id: string, input: { paid_on: string; method: PaymentMethod }): Promise<Bill> {
    return (await http.post<ApiResponse<Bill>>(`${BASE}/payables/${id}/pay`, input)).data
  },
  async deleteBill(id: string): Promise<void> {
    await http.delete(`${BASE}/payables/${id}`)
  },
  async getExpenses(f: { period?: Period; from_date?: string; to_date?: string; q?: string; page: number; page_size: number }): Promise<ExpenseList> {
    return (await http.get<ApiResponse<ExpenseList>>(`${BASE}/expenses`, { params: clean(f) })).data
  },
  async getExpenseCategories(): Promise<{ defaults: string[]; custom: string[] }> {
    return (await http.get<ApiResponse<{ defaults: string[]; custom: string[] }>>(`${BASE}/expenses/categories`)).data
  },
  async createExpense(input: ExpenseInput): Promise<Expense> {
    return (await http.post<ApiResponse<Expense>>(`${BASE}/expenses`, input)).data
  },
  async updateExpense(id: string, input: Partial<ExpenseInput>): Promise<Expense> {
    return (await http.patch<ApiResponse<Expense>>(`${BASE}/expenses/${id}`, input)).data
  },
  async deleteExpense(id: string): Promise<void> {
    await http.delete(`${BASE}/expenses/${id}`)
  },
  async getTransactions(f: AccountingFilters & { page?: number; page_size?: number; all?: boolean }): Promise<AccountingList> {
    return (await http.get<ApiResponse<AccountingList>>(`${BASE}/transactions`, { params: clean(f) })).data
  },
  /** The server builds the file, so it holds exactly the rows the filters match. */
  downloadCsv(f: AccountingFilters): Promise<Blob> {
    return http.get<Blob>(`${BASE}/transactions`, { params: clean({ ...f, format: 'csv' }), responseType: 'blob' })
  },
}
