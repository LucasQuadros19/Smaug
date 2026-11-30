import assert from "node:assert/strict"
import { interestReceived } from "../src/lib/loanPeriod.ts"

const recebi = (due_after: string | null) => ({ kind: "receipt", due_after }) as never
const adiei = { kind: "postpone", due_after: "2026-12-30" } as never
const loan = (events: never[], due_date: string | null = "2026-12-30", status = "active") =>
  ({ status, due_date, events }) as never

// Recebeu o juros e o mês seguinte começou: fica marcado.
assert.equal(interestReceived(loan([recebi("2026-12-30")]), "2026-11-30"), true)
// Até 6 dias antes ainda marcado; a 5 dias do vencimento volta ao normal.
assert.equal(interestReceived(loan([recebi("2026-12-30")]), "2026-12-24"), true)
assert.equal(interestReceived(loan([recebi("2026-12-30")]), "2026-12-25"), false)
// Vencido: normal (e a tela mostra atrasado).
assert.equal(interestReceived(loan([recebi("2026-12-30")]), "2027-01-02"), false)
// Adiou depois de receber: o juros desse mês está pendente.
assert.equal(interestReceived(loan([recebi("2026-11-30"), adiei]), "2026-11-30"), false)
// Recebimento parcial (não fechou o mês) e empréstimo quitado não marcam.
assert.equal(interestReceived(loan([recebi(null)]), "2026-11-30"), false)
assert.equal(interestReceived(loan([recebi("2026-12-30")], "2026-12-30", "paid"), "2026-11-30"), false)
// Recebimento antigo que não é o do vencimento atual, sem passo nenhum, sem vencimento.
assert.equal(interestReceived(loan([recebi("2026-11-30")]), "2026-11-01"), false)
assert.equal(interestReceived(loan([]), "2026-11-30"), false)
assert.equal(interestReceived(loan([recebi("2026-12-30")], null), "2026-11-30"), false)

console.log("loanPeriod ok")
