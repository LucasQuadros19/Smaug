import type { Loan } from "../types"

export const NEAR_DUE_DAYS = 5
/** Recebimento a mais que isso do vencimento atual não é o juros deste mês (o vencimento foi parar longe). */
export const CYCLE_DAYS = 45

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000

/** Juros do mês já recebido: o último passo foi um recebimento recente que fechou o mês e o vencimento ainda está longe. */
export function interestReceived(loan: Pick<Loan, "status" | "due_date" | "events">, today: string) {
  const last = loan.events[loan.events.length - 1]
  if (loan.status === "paid" || !loan.due_date || last?.kind !== "receipt" || last.due_after !== loan.due_date) return false
  return days(last.date, loan.due_date) <= CYCLE_DAYS && days(today, loan.due_date) > NEAR_DUE_DAYS
}
