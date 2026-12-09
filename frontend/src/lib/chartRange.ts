import { addDays, addMonths } from "./format.ts"

/** Um intervalo de datas "AAAA-MM-DD", com as duas pontas incluídas. */
export type DateRange = { from: string; to: string }

export type Preset = "1m" | "3m" | "6m" | "ano" | "1a" | "tudo"

export const PRESETS: { value: Preset; label: string }[] = [
  { value: "1m", label: "1M" },
  { value: "3m", label: "3M" },
  { value: "6m", label: "6M" },
  { value: "ano", label: "Este ano" },
  { value: "1a", label: "1A" },
  { value: "tudo", label: "Tudo" },
]

const MONTHS: Record<Exclude<Preset, "ano" | "tudo">, number> = { "1m": 1, "3m": 3, "6m": 6, "1a": 12 }

/** O intervalo de um atalho, terminando hoje. "tudo" não corta nada (null). */
export function presetRange(preset: Preset, today: string): DateRange | null {
  if (preset === "tudo") return null
  if (preset === "ano") return { from: `${today.slice(0, 4)}-01-01`, to: today }
  return { from: addMonths(today, -MONTHS[preset]), to: today }
}

/** O ponto do gráfico ("2026-08" mês ou "2026-08-25" dia) está no intervalo? Mês vale se cruza o intervalo. */
export function inRange(period: string, range: DateRange | null): boolean {
  if (!range) return true
  return period >= range.from.slice(0, period.length) && period <= range.to.slice(0, period.length)
}

/** Quanto mudou de um ponto a outro, como nos gráficos de ações. Sem % quando parte do zero. */
export function change(first: number, last: number) {
  const amount = last - first
  return { amount, percent: first !== 0 ? (amount / Math.abs(first)) * 100 : null }
}

/** As duas pontas em ordem, seja qual for o lado para onde o mouse foi. */
export function ordered(a: number, b: number): [number, number] {
  return a <= b ? [a, b] : [b, a]
}

/** De quando a quando vai um ponto do gráfico: o mês inteiro ("2026-08"), a semana que começa
 *  na data (`weekly`) ou o próprio dia. */
export function periodBounds(period: string, weekly = false): DateRange {
  if (period.length === 7) return { from: `${period}-01`, to: addDays(addMonths(`${period}-01`, 1), -1) }
  return { from: period, to: weekly ? addDays(period, 6) : period }
}
