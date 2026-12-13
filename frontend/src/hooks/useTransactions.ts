import type { DateRange } from "../lib/chartRange"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { transactionsApi, type TransactionFilters, type TransactionInput, type TransferInput } from "../api/transactions"
import { toast, toastError } from "../lib/toast"
import type { AnalyticsGranularity } from "../types"

export function useTransactions(filters: TransactionFilters) {
  return useQuery({
    queryKey: ["transactions", filters],
    queryFn: () => transactionsApi.list(filters),
    placeholderData: (previous) => previous,
  })
}

export function useAnalytics(granularity: AnalyticsGranularity, ref: string, monthStart: number, range?: DateRange | null) {
  return useQuery({
    queryKey: ["transactions", "analytics", granularity, ref, monthStart, range ?? null],
    queryFn: () => transactionsApi.analytics(granularity, ref, monthStart, range),
    retry: false,
    placeholderData: (previous) => previous,
  })
}

export function useSetLeftover() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ month, amount }: { month: string; amount: number | null }) =>
      transactionsApi.setLeftover(month, amount),
    onSuccess: (_, { amount }) => {
      toast(amount === null ? "Sobra informada apagada" : "Sobra informada salva")
      queryClient.invalidateQueries({ queryKey: ["transactions", "analytics"] })
    },
    onError: toastError,
  })
}

export function useTransactionMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["transactions"] })
    queryClient.invalidateQueries({ queryKey: ["dashboard"] })
    queryClient.invalidateQueries({ queryKey: ["accounts"] })
    queryClient.invalidateQueries({ queryKey: ["budgets"] })
    queryClient.invalidateQueries({ queryKey: ["playlists"] })
  }

  const create = useMutation({
    mutationFn: (data: TransactionInput) => transactionsApi.create(data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<TransactionInput> }) =>
      transactionsApi.update(id, data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: (id: number) => transactionsApi.remove(id),
    onSuccess: invalidate,
  })
  const transfer = useMutation({
    mutationFn: (data: TransferInput) => transactionsApi.transfer(data),
    onSuccess: invalidate,
  })

  return { create, update, remove, transfer }
}
