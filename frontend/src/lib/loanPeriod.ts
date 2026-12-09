import type { Loan } from "../types"
import { isoDate } from "./format.ts"

/** Recebimento a mais que isso do vencimento atual não é o juros deste mês (o vencimento foi parar longe). */
export const CYCLE_DAYS = 45

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000

/** Início do mês que contém `today` e do seguinte, quando o mês começa no dia `startDay` (com 15, vai de 15 a 14). */
export function monthBounds(today: string, startDay: number): [string, string] {
  const [y, m, d] = today.split("-").map(Number)
  const month = d >= startDay ? m - 1 : m - 2
  return [isoDate(new Date(y, month, startDay)), isoDate(new Date(y, month + 1, startDay))]
}

/** "recebido" (verde): o juros entrou neste mês. "adiantado" (azul): entrou antes de o mês virar, mas o
 * vencimento já foi para o mês seguinte. Os dois valem até o mês virar. */
export function interestState(loan: Pick<Loan, "status" | "due_date" | "events">, today: string, startDay = 1) {
  const last = loan.events[loan.events.length - 1]
  if (loan.status === "paid" || !loan.due_date || loan.due_date < today) return null
  if (last?.kind !== "receipt" || last.due_after !== loan.due_date) return null
  const [start, next] = monthBounds(today, startDay)
  if (last.date >= start) return "recebido"
  return loan.due_date >= next && days(last.date, loan.due_date) <= CYCLE_DAYS ? "adiantado" : null
}
