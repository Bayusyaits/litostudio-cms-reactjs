import { useQuery } from '@tanstack/react-query'
import { accountingService } from '@/services/accounting.service'
import { rangeKey, rangeParams, rangeValid, type RangeSel } from './accounting.format'

export function useAccountingSummary(range: RangeSel) {
  return useQuery({
    queryKey: ['accounting', 'summary', rangeKey(range)], queryFn: () => accountingService.getSummary(rangeParams(range)),
    enabled: rangeValid(range), staleTime: 60_000,
  })
}

export function useProfitLoss(range: RangeSel) {
  return useQuery({
    queryKey: ['accounting', 'profit-loss', rangeKey(range)], queryFn: () => accountingService.getProfitLoss(rangeParams(range)),
    enabled: rangeValid(range), staleTime: 60_000,
  })
}

export function useQuality(range: RangeSel) {
  return useQuery({
    queryKey: ['accounting', 'quality', rangeKey(range)], queryFn: () => accountingService.getQuality(rangeParams(range)),
    enabled: rangeValid(range), staleTime: 60_000,
  })
}

export function useCashFlow(range: RangeSel) {
  return useQuery({
    queryKey: ['accounting', 'cash-flow', rangeKey(range)], queryFn: () => accountingService.getCashFlow(rangeParams(range)),
    enabled: rangeValid(range), staleTime: 60_000,
  })
}

// Receivables and payables are what is owed today, so they do not depend on the period.
export function useReceivables() {
  return useQuery({ queryKey: ['accounting', 'receivables'], queryFn: accountingService.getReceivables, staleTime: 60_000 })
}

export function usePayablesSummary() {
  return useQuery({ queryKey: ['accounting', 'payables-summary'], queryFn: accountingService.getPayablesSummary, staleTime: 60_000 })
}
