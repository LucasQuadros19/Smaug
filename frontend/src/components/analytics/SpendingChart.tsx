import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card } from "../ui/Card"
import { formatCurrency, todayISO } from "../../lib/format"
import { AXIS_COLOR, GRID_COLOR, NEGATIVE, analyticsPeriod, analyticsTick } from "../../lib/chartTheme"
import type { AnalyticsGranularity, AnalyticsPeriod, CategoryBreakdown } from "../../types"

function SpendingTooltip({ active, payload, granularity, average, byKey, today }: any) {
  if (!active || !payload?.length) return null
  const point: AnalyticsPeriod = payload[0].payload
  const top = Object.entries(point.categories)
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 3)
    .map(([key, totals]) => ({ ...(byKey.get(key) as CategoryBreakdown | undefined), key, total: totals.total }))
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-[#161923]">
      <p className="mb-1 font-medium text-slate-600 dark:text-slate-300">
        {analyticsPeriod(point.period, granularity, point)}
        {point.start <= today && today <= point.end && " · até agora"}
      </p>
      <p className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
        Gastou <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(point.expense)}</span>
      </p>
      {average > 0 && point.expense > 0 && (
        <p className="text-slate-400">
          {point.expense >= average ? "+" : "−"}
          {Math.abs(Math.round((point.expense / average - 1) * 100))}% da média
        </p>
      )}
      {top.length > 0 && (
        <div className="mt-1.5 space-y-0.5 border-t border-slate-100 pt-1.5 dark:border-white/5">
          {top.map((c) => (
            <p key={c.key} className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
              <span>
                {c.icon ?? "—"} {c.name ?? "Sem categoria"}
              </span>
              <span className="tabular-nums">{formatCurrency(c.total)}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

/** Quanto foi embora em cada período, contra a média dos já fechados. */
export function SpendingChart({
  periods,
  granularity,
  average,
  unit,
  categories,
  selected,
  onSelect,
}: {
  periods: AnalyticsPeriod[]
  granularity: AnalyticsGranularity
  /** O mesmo do card "Gasto médio". */
  average: number
  unit: string
  categories: CategoryBreakdown[]
  selected: string | null
  onSelect: (period: string) => void
}) {
  const today = todayISO()
  const current = periods.find((p) => p.start <= today && today <= p.end)
  // A chave "0" é o que ficou sem categoria, como vem do servidor.
  const byKey = new Map(categories.map((c) => [String(c.category_id ?? 0), c]))

  return (
    <Card>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Quanto gastei</h3>
      <p className="mt-1 text-xs text-slate-400">Cada {unit} contra a sua média · clique numa barra para ver as categorias dela</p>
      <div className="my-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
        <span>
          Média por {unit}: <b className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(average)}</b>
        </span>
        {current && (
          <span>
            Até agora: <b className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(current.expense)}</b>
            {average > 0 && ` · ${Math.round((current.expense / average) * 100)}% da média`}
          </span>
        )}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={periods}
            margin={{ left: 0, right: 8, top: 10 }}
            onClick={(state) => state?.activeLabel != null && onSelect(String(state.activeLabel))}
            className="cursor-pointer"
          >
            <CartesianGrid stroke={GRID_COLOR} strokeOpacity={0.15} vertical={false} />
            <XAxis
              dataKey="period"
              tickFormatter={(p) => analyticsTick(p, granularity)}
              tick={{ fill: AXIS_COLOR, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              interval="equidistantPreserveStart"
              minTickGap={8}
            />
            <YAxis
              tick={{ fill: AXIS_COLOR, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatCurrency(v).replace("R$", "").replace(/,00$/, "").trim()}
              width={70}
            />
            <Tooltip
              content={<SpendingTooltip granularity={granularity} average={average} byKey={byKey} today={today} />}
              cursor={{ fill: GRID_COLOR, fillOpacity: 0.08 }}
            />
            {average > 0 && (
              <ReferenceLine
                y={average}
                stroke={AXIS_COLOR}
                strokeDasharray="4 4"
                label={{ value: "média", position: "insideTopLeft", fill: AXIS_COLOR, fontSize: 11 }}
              />
            )}
            <Bar dataKey="expense" maxBarSize={28} radius={[4, 4, 0, 0]} fill={NEGATIVE}>
              {periods.map((p) => (
                <Cell
                  key={p.period}
                  fillOpacity={(selected && selected !== p.period ? 0.35 : 1) * (p === current ? 0.55 : 1)}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
