import assert from "node:assert/strict"
import { interestState, monthBounds } from "../src/lib/loanPeriod.ts"

const recebi = (due_after: string | null, date = "2026-11-30") => ({ kind: "receipt", date, due_after }) as never
const adiei = { kind: "postpone", date: "2026-11-30", due_after: "2026-12-30" } as never
const loan = (events: never[], due_date: string | null = "2026-12-30", status = "active") =>
  ({ status, due_date, events }) as never

// Mês: dia 1 = calendário; dia 15 = de 15 a 14 do seguinte.
assert.deepEqual(monthBounds("2026-12-08", 1), ["2026-12-01", "2027-01-01"])
assert.deepEqual(monthBounds("2026-12-08", 15), ["2026-11-15", "2026-12-15"])
assert.deepEqual(monthBounds("2026-12-15", 15), ["2026-12-15", "2027-01-15"])
assert.deepEqual(monthBounds("2027-01-10", 15), ["2026-12-15", "2027-01-15"])

// Recebeu neste mês: verde até o mês virar; virou, perde a cor.
assert.equal(interestState(loan([recebi("2026-12-30")]), "2026-11-30"), "recebido")
assert.equal(interestState(loan([recebi("2026-12-30")]), "2026-12-01"), null)
const dia20 = loan([recebi("2026-12-20", "2026-11-20")], "2026-12-20")
assert.equal(interestState(dia20, "2026-12-14", 15), "recebido")
assert.equal(interestState(dia20, "2026-12-15", 15), null)

// Pagou adiantado (13/12 o que vence 16/12, mês vira no 15): verde até virar, azul o mês todo, depois normal.
const adiantado = loan([recebi("2027-01-16", "2026-12-13")], "2027-01-16")
assert.equal(interestState(adiantado, "2026-12-13", 15), "recebido")
assert.equal(interestState(adiantado, "2026-12-15", 15), "adiantado")
assert.equal(interestState(adiantado, "2027-01-14", 15), "adiantado")
assert.equal(interestState(adiantado, "2027-01-15", 15), null)
// Mês do calendário: pagou 28/11 o que vence 02/12.
const dia02 = loan([recebi("2027-01-02", "2026-11-28")], "2027-01-02")
assert.equal(interestState(dia02, "2026-12-01"), "adiantado")
assert.equal(interestState(dia02, "2027-01-01"), null)

// Recebeu em 10/11 e o vencimento foi para 07/01 (um mês a mais): em dezembro não está pago.
assert.equal(interestState(loan([recebi("2027-01-07", "2026-11-10")], "2027-01-07"), "2026-12-08"), null)
// Adiou depois de receber, parcial, quitado, vencido, sem passo, sem vencimento: normal.
assert.equal(interestState(loan([recebi("2026-11-30"), adiei]), "2026-11-30"), null)
assert.equal(interestState(loan([recebi(null)]), "2026-11-30"), null)
assert.equal(interestState(loan([recebi("2026-12-30")], "2026-12-30", "paid"), "2026-11-30"), null)
assert.equal(interestState(loan([recebi("2026-12-05", "2026-12-01")], "2026-12-05"), "2026-12-08"), null)
assert.equal(interestState(loan([]), "2026-11-30"), null)
assert.equal(interestState(loan([recebi("2026-12-30")], null), "2026-11-30"), null)

console.log("loanPeriod ok")
