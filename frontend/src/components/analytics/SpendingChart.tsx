import { Card } from "../ui/Card"
import { formatCurrency, todayISO } from "../../lib/format"
import { analyticsPeriod } from "../../lib/chartTheme"
import type { AnalyticsGranularity, AnalyticsPeriod, CategoryBreakdown } from "../../types"

const SHOWN = 8

/**
 * Onde o gasto de um período fugiu do normal: cada categoria contra a média dela nos outros
 * períodos fechados. Diz *por que* o mês foi caro, não só que foi.
 */
export function SpendingChart({
  periods,
  granularity,
  unit,
  categories,
  selected,
}: {
  periods: AnalyticsPeriod[]
  granularity: AnalyticsGranularity
  unit: string
  categories: CategoryBreakdown[]
  /** Período clicado nos outros gráficos; sem ele, o último já fechado. */
  selected: string | null
}) {
  const today = todayISO()
  const used = periods.slice(Math.max(periods.findIndex((p) => p.income || p.expense), 0))
  const closed = used.filter((p) => p.end < today)
  const focus = used.find((p) => p.period === selected) ?? closed.at(-1)
  const others = closed.filter((p) => p !== focus)
  // A chave "0" é o que ficou sem categoria, como vem do servidor.
  const byKey = new Map(categories.map((c) => [String(c.category_id ?? 0), c]))

  if (!focus || others.length === 0) {
    return (
      <Card>
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Quanto gastei fora do normal</h3>
        <p className="mt-3 text-sm text-slate-400">
          Precisa de pelo menos dois {unit === "mês" ? "meses" : `${unit}s`} fechados com lançamentos para comparar.
        </p>
      </Card>
    )
  }

  const average = (key: string) => others.reduce((sum, p) => sum + (p.categories[key]?.total ?? 0), 0) / others.length
  const keys = new Set([...Object.keys(focus.categories), ...others.flatMap((p) => Object.keys(p.categories))])
  const rows = [...keys]
    .map((key) => {
      const now = focus.categories[key]?.total ?? 0
      const usual = average(key)
      return { key, now, usual, diff: now - usual, info: byKey.get(key) }
    })
    .filter((r) => Math.abs(r.diff) >= 1)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
    .slice(0, SHOWN)
  const usualTotal = others.reduce((sum, p) => sum + p.expense, 0) / others.length
  const diffTotal = focus.expense - usualTotal
  const scale = Math.max(...rows.map((r) => Math.abs(r.diff)), 1)
  const running = focus.start <= today && today <= focus.end

  return (
    <Card>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Quanto gastei fora do normal</h3>
      <p className="mt-1 text-xs text-slate-400">
        {analyticsPeriod(focus.period, granularity, focus)}
        {running && " (até agora)"} contra a média dos outros {others.length} {others.length === 1 ? unit : unit === "mês" ? "meses" : `${unit}s`} ·
        clique num período nos outros gráficos para trocar
      </p>

      <div className="my-3 grid grid-cols-3 gap-2 text-sm">
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Gastou</p>
          <p className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(focus.expense)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Normal (média)</p>
          <p className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(usualTotal)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Diferença</p>
          <p className={diffTotal > 0 ? "font-semibold text-rose-600 dark:text-rose-400" : "font-semibold text-emerald-600 dark:text-emerald-400"}>
            {diffTotal > 0 ? "+" : "−"}
            {formatCurrency(Math.abs(diffTotal))}
            {usualTotal > 0 && <span className="text-xs font-normal"> ({Math.round((diffTotal / usualTotal) * 100)}%)</span>}
          </p>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-slate-400">Nenhuma categoria fugiu da média.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-2 text-xs">
              <span className="truncate text-slate-600 dark:text-slate-300" title={r.info?.name ?? "Sem categoria"}>
                {r.info?.icon ?? "—"} {r.info?.name ?? "Sem categoria"}
              </span>
              {/* Barra a partir do meio: para a direita gastou mais que o normal, para a esquerda menos. */}
              <span className="relative h-3">
                <span className="absolute inset-y-0 left-1/2 w-px bg-slate-200 dark:bg-white/10" />
                <span
                  className={`absolute inset-y-0 rounded ${r.diff > 0 ? "left-1/2 bg-rose-500/80" : "right-1/2 bg-emerald-500/80"}`}
                  style={{ width: `${(Math.abs(r.diff) / scale) * 50}%` }}
                />
              </span>
              <span className="text-right tabular-nums">
                <b className={r.diff > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}>
                  {r.diff > 0 ? "+" : "−"}
                  {formatCurrency(Math.abs(r.diff))}
                </b>
                <span className="block whitespace-nowrap text-[11px] text-slate-400">
                  {formatCurrency(r.now)} · normal {formatCurrency(r.usual)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
