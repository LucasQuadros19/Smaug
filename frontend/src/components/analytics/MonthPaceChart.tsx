import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card } from "../ui/Card"
import { useAnalytics } from "../../hooks/useTransactions"
import { addDays, ddmm, formatCurrency, monthStartOf, todayISO } from "../../lib/format"
import { AXIS_COLOR, GRID_COLOR, NEGATIVE } from "../../lib/chartTheme"

type Row = { index: number; day: string; previousDay: string; current: number | null; projected: number | null; previous: number | null }

function PaceTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const row: Row = payload[0].payload
  const line = (label: string, value: number, strong = false) => (
    <p className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
      {label} <span className={strong ? "font-semibold tabular-nums text-slate-800 dark:text-slate-100" : "tabular-nums"}>{formatCurrency(value)}</span>
    </p>
  )
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-[#161923]">
      <p className="mb-1 font-medium text-slate-600 dark:text-slate-300">
        {ddmm(row.day)} · {row.index}º dia do mês
      </p>
      {row.current !== null && line("Gastou até aqui", row.current, true)}
      {row.current === null && row.projected !== null && line("Previsão até aqui", row.projected, true)}
      {row.previous !== null && line(`Mês passado (${ddmm(row.previousDay)})`, row.previous)}
    </div>
  )
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0)

/**
 * O mês em andamento: quanto já foi, para onde vai e quanto ainda dá para gastar.
 * A previsão supõe que o resto do mês seja como o resto do mês passado (as contas
 * caem nos mesmos dias), e não uma média por dia que ignora o cartão no dia 5.
 */
export function MonthPaceChart({ startDay, average }: { startDay: number; average: number }) {
  const today = todayISO()
  const start = monthStartOf(today, startDay)
  const previousStart = monthStartOf(today, startDay, -1)
  const end = addDays(monthStartOf(today, startDay, 1), -1)
  const { data } = useAnalytics("day", today, startDay, { from: previousStart, to: end })

  const byDay = new Map((data?.periods ?? []).map((p) => [p.period, p]))
  const length = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1
  const days = Array.from({ length }, (_, i) => ({ day: addDays(start, i), previousDay: addDays(previousStart, i) }))
  const todayIndex = days.findIndex((d) => d.day === today)
  const spent = (d: string) => byDay.get(d)?.expense ?? 0
  const earned = (d: string) => byDay.get(d)?.income ?? 0
  const inPrevious = (d: string) => d < start

  const elapsed = days.slice(0, todayIndex + 1)
  const rest = days.slice(todayIndex + 1)
  const soFar = sum(elapsed.map((d) => spent(d.day)))
  const previousSoFar = sum(elapsed.filter((d) => inPrevious(d.previousDay)).map((d) => spent(d.previousDay)))
  const hasPrevious = days.some((d) => inPrevious(d.previousDay) && spent(d.previousDay) > 0)
  const perDay = soFar / Math.max(elapsed.length, 1)
  // O que falta: como o resto do mês passado; sem mês passado, a média por dia até aqui.
  const restOf = (d: { previousDay: string }) => (hasPrevious ? (inPrevious(d.previousDay) ? spent(d.previousDay) : 0) : perDay)
  const forecast = soFar + sum(rest.map(restOf))
  const income = sum(elapsed.map((d) => earned(d.day)))
  const restIncome = hasPrevious ? sum(rest.filter((d) => inPrevious(d.previousDay)).map((d) => earned(d.previousDay))) : 0
  const leftover = income + restIncome - forecast
  const allowance = average > 0 ? average - soFar : null

  const rows: Row[] = []
  let current = 0
  let previous = 0
  let projected = soFar
  for (const [i, d] of days.entries()) {
    current += spent(d.day)
    if (inPrevious(d.previousDay)) previous += spent(d.previousDay)
    if (i > todayIndex) projected += restOf(d)
    rows.push({
      index: i + 1,
      day: d.day,
      previousDay: d.previousDay,
      current: i <= todayIndex ? current : null,
      // A linha da previsão sai de hoje, colada na de verdade.
      projected: todayIndex >= 0 && i >= todayIndex ? projected : null,
      previous: inPrevious(d.previousDay) ? previous : null,
    })
  }
  const diff = previousSoFar > 0 ? (soFar / previousSoFar - 1) * 100 : null
  const tone = (bad: boolean) => (bad ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400")

  return (
    <Card>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Ritmo do mês e previsão</h3>
      <p className="mt-1 text-xs text-slate-400">
        De {ddmm(start)} a {ddmm(end)} · a previsão supõe que o resto do mês seja como o do mês passado
      </p>

      <div className="my-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Gastou até hoje</p>
          <p className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(soFar)}</p>
          {diff !== null && (
            <p className={`text-[11px] ${tone(diff > 0)}`}>
              {diff > 0 ? "+" : "−"}
              {Math.abs(Math.round(diff))}% vs o mesmo dia do mês passado
            </p>
          )}
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Deve fechar o mês em</p>
          <p className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(forecast)}</p>
          {average > 0 && (
            <p className={`text-[11px] ${tone(forecast > average)}`}>
              {formatCurrency(Math.abs(forecast - average))} {forecast > average ? "acima" : "abaixo"} da média
            </p>
          )}
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Deve sobrar</p>
          <p className={`font-semibold ${leftover < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-800 dark:text-slate-100"}`}>
            {formatCurrency(leftover)}
          </p>
          <p className="text-[11px] text-slate-400">
            entrou {formatCurrency(income)}
            {restIncome > 0 && ` + ${formatCurrency(restIncome)} previsto`}
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-white/5">
          <p className="text-xs text-slate-400">Para ficar na média</p>
          {allowance === null ? (
            <p className="text-slate-400">sem média ainda</p>
          ) : allowance <= 0 ? (
            <p className="font-semibold text-rose-600 dark:text-rose-400">já passou {formatCurrency(-allowance)}</p>
          ) : (
            <>
              <p className="font-semibold text-slate-800 dark:text-slate-100">ainda pode {formatCurrency(allowance)}</p>
              {rest.length > 0 && (
                <p className="text-[11px] text-slate-400">
                  {formatCurrency(allowance / rest.length)} por dia nos {rest.length} dias que faltam
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ left: 0, right: 8, top: 10 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeOpacity={0.15} vertical={false} />
            <XAxis dataKey="day" tickFormatter={ddmm} tick={{ fill: AXIS_COLOR, fontSize: 12 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
            <YAxis
              tick={{ fill: AXIS_COLOR, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatCurrency(v).replace(/R\$\s?/, "").replace(/,00$/, "")}
              width={70}
            />
            <Tooltip content={<PaceTooltip />} />
            {average > 0 && (
              <ReferenceLine
                y={average}
                stroke={AXIS_COLOR}
                strokeDasharray="4 4"
                label={{ value: "média do mês", position: "insideTopLeft", fill: AXIS_COLOR, fontSize: 11 }}
              />
            )}
            <Line dataKey="previous" name="Mês passado" stroke={AXIS_COLOR} strokeOpacity={0.6} strokeDasharray="5 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
            <Line dataKey="projected" name="Previsão" stroke={NEGATIVE} strokeOpacity={0.55} strokeDasharray="3 3" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="current" name="Este mês" stroke={NEGATIVE} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: NEGATIVE }} aria-hidden />
          Este mês
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-dashed" style={{ borderColor: NEGATIVE, opacity: 0.6 }} aria-hidden />
          Previsão
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 border-t-2 border-dashed" style={{ borderColor: AXIS_COLOR }} aria-hidden />
          Mês passado
        </span>
      </div>
    </Card>
  )
}
