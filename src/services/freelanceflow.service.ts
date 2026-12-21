// Client for apps/backend/src/modules/freelanceflow/freelanceflow.cms.routes.ts.
import { http } from '@litostudio/ui-cms'
import type { ApiResponse } from '@/types/api.types'

export type QuotationStatus = 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired' | 'cancelled'
export type ProjectStatus = 'pending_payment' | 'active' | 'completed' | 'cancelled'
export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'review' | 'revision' | 'done' | 'cancelled'

export interface Milestone { label: string; amount: number; due_days?: number }

export interface Quotation {
  id: string; site_id: string; customer_name: string; customer_email: string; title: string; scope: string
  milestones: Milestone[]; total_amount: number; currency: string; status: QuotationStatus; valid_until: string | null; created_at: string
}
export interface Project {
  id: string; site_id: string; name: string; customer_name: string; customer_email: string; status: ProjectStatus; created_at: string
}
export interface Checkpoint { id: string; position: number; label: string; status: string; due_at: string | null; completed_at: string | null; amount: number | null; order_id: string | null }
export interface TimelineEvent { id: string; type: string; message: string | null; actor_type: string; visibility: string; created_at: string }
export interface Task { id: string; title: string; status: TaskStatus; priority: string; due_at: string | null; customer_visible: boolean }
export interface Deliverable {
  id: string; key: string; version: number; status: string; file_url: string; file_name: string | null
  notes: string | null; preview: boolean; review_note: string | null; created_at: string
}
export interface ProjectDetail { project: Project; checkpoints: Checkpoint[]; events: TimelineEvent[]; tasks: Task[]; deliverables: Deliverable[]; customer_path: string }

export interface FinanceBalance { available: number; pending: number; paid_out: number }
export interface LedgerEntry { id: string; project_id: string | null; order_id: string | null; entry_type: string; amount: number; currency: string; available_at: string; created_at: string }
export interface Payout { id: string; amount: number; currency: string; status: 'requested' | 'approved' | 'paid' | 'rejected' | 'cancelled'; bank_ref: string | null; note: string | null; requested_at: string; paid_at: string | null }
export interface Finance {
  balance: FinanceBalance; ledger: LedgerEntry[]; payouts: Payout[]; has_payout_account: boolean
  rules: { commission_percent: number; payout_hold_days: number; payout_min: number }
}

export type CaseStatus = 'open' | 'responded' | 'in_review' | 'resolved' | 'rejected' | 'closed'
export interface FfCase {
  id: string; subject_id: string; case_type: 'complaint' | 'warranty'; title: string; description: string; status: CaseStatus
  amount_disputed: number; held_amount: number; response_due_at: string; outcome: string | null; refund_amount: number | null
  decision_reason: string | null; created_at: string
}
export interface CaseMessage { id: string; type: string; message: string | null; actor_type: string; url: string | null; created_at: string }

export interface CreateQuotationInput {
  site_id: string; customer_name: string; customer_email: string; title: string; scope?: string; milestones: Milestone[]
}

const BASE = '/api/v1/cms/freelanceflow'
const qs = (p: Record<string, string | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(p)) if (v) q.set(k, v)
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const freelanceflowService = {
  async listQuotations(params: { site_id?: string; status?: string } = {}): Promise<Quotation[]> {
    return (await http.get<{ data: Quotation[] }>(`${BASE}/quotations${qs(params)}`)).data
  },
  async createQuotation(input: CreateQuotationInput): Promise<Quotation> {
    return (await http.post<ApiResponse<Quotation>>(`${BASE}/quotations`, input)).data
  },
  async sendQuotation(id: string): Promise<Quotation & { customer_path: string }> {
    return (await http.post<ApiResponse<Quotation & { customer_path: string }>>(`${BASE}/quotations/${id}/send`, {})).data
  },
  async cancelQuotation(id: string): Promise<Quotation> {
    return (await http.post<ApiResponse<Quotation>>(`${BASE}/quotations/${id}/cancel`, {})).data
  },
  async listProjects(params: { site_id?: string; status?: string } = {}): Promise<Project[]> {
    return (await http.get<{ data: Project[] }>(`${BASE}/projects${qs(params)}`)).data
  },
  async getProject(id: string): Promise<ProjectDetail> {
    return (await http.get<ApiResponse<ProjectDetail>>(`${BASE}/projects/${id}`)).data
  },
  async addNote(id: string, message: string, visible_to_customer: boolean): Promise<void> {
    await http.post(`${BASE}/projects/${id}/notes`, { message, visible_to_customer })
  },
  async addTask(id: string, input: { title: string; customer_visible?: boolean }): Promise<Task> {
    return (await http.post<ApiResponse<Task>>(`${BASE}/projects/${id}/tasks`, input)).data
  },
  async submitDeliverable(id: string, input: { key: string; file_url: string; notes?: string; preview?: boolean }): Promise<Deliverable> {
    return (await http.post<ApiResponse<Deliverable>>(`${BASE}/projects/${id}/deliverables`, input)).data
  },
  async getFinance(siteId: string): Promise<Finance> {
    return (await http.get<ApiResponse<Finance>>(`${BASE}/finance${qs({ site_id: siteId })}`)).data
  },
  async requestPayout(siteId: string, amount: number): Promise<Payout> {
    return (await http.post<ApiResponse<Payout>>(`${BASE}/finance/payouts`, { site_id: siteId, amount })).data
  },
  async cancelPayout(id: string): Promise<Payout> {
    return (await http.post<ApiResponse<Payout>>(`${BASE}/finance/payouts/${id}/cancel`, {})).data
  },
  async listCases(params: { site_id?: string; status?: string } = {}): Promise<FfCase[]> {
    return (await http.get<{ data: FfCase[] }>(`${BASE}/cases${qs(params)}`)).data
  },
  async getCase(id: string): Promise<{ case: FfCase; messages: CaseMessage[] }> {
    return (await http.get<ApiResponse<{ case: FfCase; messages: CaseMessage[] }>>(`${BASE}/cases/${id}`)).data
  },
  async answerCase(id: string, action: 'respond' | 'message', input: { message: string; url?: string }): Promise<FfCase> {
    return (await http.post<ApiResponse<FfCase>>(`${BASE}/cases/${id}/${action}`, input)).data
  },
  async updateTask(id: string, patch: Partial<Pick<Task, 'status' | 'title' | 'customer_visible'>>): Promise<Task> {
    return (await http.patch<ApiResponse<Task>>(`${BASE}/tasks/${id}`, patch)).data
  },
}
