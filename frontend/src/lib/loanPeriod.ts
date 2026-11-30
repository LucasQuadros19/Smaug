import type { Loan } from "../types"

export const NEAR_DUE_DAYS = 5

/** Juros do mês já recebido: o último passo foi um recebimento que fechou o mês e o vencimento ainda está longe. */
export function interestReceived(loan: Pick<Loan, "status" | "due_date" | "events">, today: string) {
  const last = loan.events[loan.events.length - 1]
  if (loan.status === "paid" || !loan.due_date || last?.kind !== "receipt" || last.due_after !== loan.due_date) return false
  return (Date.parse(loan.due_date) - Date.parse(today)) / 86_400_000 > NEAR_DUE_DAYS
}
