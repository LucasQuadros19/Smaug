import assert from "node:assert/strict"
import { change, inRange, ordered, periodBounds, presetRange } from "../src/lib/chartRange.ts"

assert.deepEqual(presetRange("1m", "2026-12-08"), { from: "2026-11-08", to: "2026-12-08" })
assert.deepEqual(presetRange("6m", "2026-03-31"), { from: "2025-09-30", to: "2026-03-31" })
assert.deepEqual(presetRange("1a", "2026-02-28"), { from: "2025-02-28", to: "2026-02-28" })
assert.deepEqual(presetRange("ano", "2026-12-08"), { from: "2026-01-01", to: "2026-12-08" })
assert.equal(presetRange("tudo", "2026-12-08"), null)

const range = { from: "2026-03-10", to: "2026-05-20" }
assert.equal(inRange("2026-03-10", range), true)
assert.equal(inRange("2026-03-09", range), false)
assert.equal(inRange("2026-05-20", range), true)
assert.equal(inRange("2026-05-21", range), false)
// Mês que cruza o intervalo entra inteiro (a série mensal não tem dia).
assert.equal(inRange("2026-03", range), true)
assert.equal(inRange("2026-05", range), true)
assert.equal(inRange("2026-02", range), false)
assert.equal(inRange("2026-06", range), false)
assert.equal(inRange("1999-01-01", null), true)

const subiu = change(100_000, 109_194.43)
assert.equal(subiu.amount.toFixed(2), "9194.43")
assert.equal(subiu.percent?.toFixed(2), "9.19")
assert.deepEqual(change(-200, -100), { amount: 100, percent: 50 })
assert.deepEqual(change(0, 50), { amount: 50, percent: null })
assert.deepEqual(ordered(7, 2), [2, 7])
assert.deepEqual(ordered(2, 7), [2, 7])

assert.deepEqual(periodBounds("2026-02"), { from: "2026-02-01", to: "2026-02-28" })
assert.deepEqual(periodBounds("2026-12"), { from: "2026-12-01", to: "2026-12-31" })
assert.deepEqual(periodBounds("2026-08-25"), { from: "2026-08-25", to: "2026-08-25" })
assert.deepEqual(periodBounds("2026-12-28", true), { from: "2026-12-28", to: "2027-01-03" })

console.log("chartRange ok")
