import type { DateRange } from "../lib/chartRange"
import { api } from "./client"
import type { Analytics, AnalyticsGranularity, Transaction, TransactionPage, TransactionScope } from "../types"

export type TransactionInput = {
  description: string
  account_id: number | null
  category_id: number | null
  playlist_id?: number | null
  amount: number
  type: Transaction["type"]
  date: string
  notes?: string | null
}

export type TransactionFilters = {
  account_id?: number
  category_id?: number
  playlist_id?: number
  type?: Transaction["type"]
  start_date?: string
  end_date?: string
  search?: string
  scope?: TransactionScope
  page?: number
  per_page?: number
}

export const transactionsApi = {
  list: (filters: TransactionFilters = {}) =>
    api.get<TransactionPage>("/transactions", { params: filters }),
  create: (data: TransactionInput) =>
    api.post<Transaction>("/transactions", data),
  update: (id: number, data: Partial<TransactionInput>) =>
    api.put<Transaction>(`/transactions/${id}`, data),
  remove: (id: number) => api.delete(`/transactions/${id}`),
  /** `range`: período escolhido por data, no lugar da janela padrão de `ref`. */
  analytics: (granularity: AnalyticsGranularity, ref: string, monthStart: number, range?: DateRange | null) =>
    api.get<Analytics>("/transactions/analytics", {
      params: { granularity, ref, month_start: monthStart, ...(range && { start: range.from, end: range.to }) },
    }),
  /** `amount` null apaga a sobra informada do mês ("2026-10"). */
  setLeftover: (month: string, amount: number | null) =>
    api.put<void>(`/transactions/leftovers/${month}`, { amount }),
}
