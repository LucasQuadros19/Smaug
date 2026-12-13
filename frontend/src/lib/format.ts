const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
})

// "Esconder valores" (Configurações): o App liga antes de desenhar as telas.
let hideValues = false
export function setHideValues(hide: boolean) {
  hideValues = hide
}

export function formatCurrency(value: number): string {
  return hideValues ? "R$ •••" : currencyFormatter.format(value)
}

const rateFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})

/** Cotação: com 2 casas o dólar a 4,9988 vira "R$ 5,00". */
export function formatRate(value: number): string {
  return rateFormatter.format(value)
}

/** Valor na moeda da posição. BTC com 8 casas: 0,05 BTC precisa aparecer. */
export function formatMoney(value: number, currency: string = "BRL"): string {
  if (currency === "BRL") return formatCurrency(value)
  if (hideValues) return `${currency} •••`
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "BTC" ? 8 : 2,
  }).format(value)
}

/** Quantidade de moeda ou cripto: "US$ 20,00", "0,001 BTC". Cripto não tem código ISO: vai com o código no fim. */
export function formatUnits(value: number, code: string, kind: string): string {
  if (kind === "currency") return formatMoney(value, code)
  if (hideValues) return `••• ${code}`
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 8 })} ${code}`
}

export function formatDate(value: string): string {
  const [year, month, day] = value.split("-")
  return `${day}/${month}/${year}`
}

export function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number)
  const date = new Date(year, m - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

/** "YYYY-MM-DD" + n dias, no calendário local. */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number)
  return isoDate(new Date(y, m - 1, d + days))
}

/** Início do mês que contém `day` quando o mês começa no dia `startDay`, `shift` meses antes ou depois. */
export function monthStartOf(day: string, startDay: number, shift = 0): string {
  const [y, m, d] = day.split("-").map(Number)
  return isoDate(new Date(y, (d >= startDay ? m - 1 : m - 2) + shift, startDay))
}

/** "2026-12-09" → "09/12". */
export const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`

/** "YYYY-MM-DD" + n meses; dia 31 vira o último dia do mês quando ele não existe. */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number)
  const last = new Date(y, m - 1 + months + 1, 0).getDate()
  return isoDate(new Date(y, m - 1 + months, Math.min(d, last)))
}

export function formatMonthLabel(month: string): string {
  const [year, m] = month.split("-").map(Number)
  const date = new Date(year, m - 1, 1)
  const label = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** "YYYY-MM-DD" no fuso de quem usa. toISOString() é UTC: depois das 21h no Brasil já é amanhã. */
export function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function todayISO(): string {
  return isoDate(new Date())
}
