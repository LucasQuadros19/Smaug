import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card } from "../ui/Card"
import { useAnalytics } from "../../hooks/useTransactions"
import { addDays, ddmm, formatCurrency, monthStartOf, todayISO } from "../../lib/format"
import { AXIS_COLOR, GRID_COLOR, NEGATIVE } from "../../lib/chartTheme"

function PaceTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-[#161923]">
      <p className="mb-1 font-medium text-slate-600 dark:text-slate-300">{row.index}º dia do mês</p>
      {row.current !== null && (
        <p className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
          Este mês ({ddmm(row.day)}) <b className="tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(row.current)}</b>
        </p>
      )}
      {row.previous !== null && (
        <p className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
          Mês passado ({ddmm(row.previousDay)}) <span className="tabular-nums">{formatCurrency(row.previous)}</span>
        </p>
      )}
    </div>
  )
}

/** Gasto somado dia a dia neste mês, contra o mês passado no mesmo ponto: dá para ver cedo se o mês vai estourar. */
export function MonthPaceChart({ startDay, average }: { startDay: number; average: number }) {
  const today = todayISO()
  const start = monthStartOf(today, startDay)
  const previousStart = monthStartOf(today, startDay, -1)
  const end = addDays(monthStartOf(today, startDay, 1), -1)
  const { data } = useAnalytics("day", today, startDay, { from: previousStart, to: end })

  const byDay = new Map((data?.periods ?? []).map((p) => [p.period, p.expense]))
  const length = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1
  const rows: { index: number; day: string; previousDay: string; current: number | null; previous: number | null }[] = []
  let current = 0
  let previous = 0
  for (let i = 0; i < length; i++) {
    const day = addDays(start, i)
    const previousDay = addDays(previousStart, i)
    current += byDay.get(day) ?? 0
    previous += previousDay < start ? (byDay.get(previousDay) ?? 0) : 0
    rows.push({
      index: i + 1,
      day,
      previousDay,
      current: day <= today ? current : null,
      previous: previousDay < start ? previous : null,
    })
  }
  const now = rows.find((r) => r.day === today)
  const diff = now && now.previous !== null && now.previous > 0 ? (now.current! / now.previous - 1) * 100 : null

  return (
    <Card>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Ritmo do mês</h3>
      <p className="mt-1 text-xs text-slate-400">
        Gasto somado dia a dia, de {ddmm(start)} a {ddmm(end)}, contra o mês passado no mesmo dia
      </p>
      <div className="my-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
        {now && (
          <span>
            Até hoje: <b className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(now.current ?? 0)}</b>
          </span>
        )}
        {now?.previous != null && (
          <span>
            Mês passado no mesmo dia: <b className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(now.previous)}</b>
            {diff !== null && (
              <span className={diff > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}>
                {" "}
                ({diff > 0 ? "+" : "−"}
                {Math.abs(Math.round(diff))}%)
              </span>
            )}
          </span>
        )}
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ left: 0, right: 8, top: 10 }}>
            <CartesianGrid stroke={GRID_COLOR} strokeOpacity={0.15} vertical={false} />
            <XAxis
              dataKey="day"
              tickFormatter={ddmm}
              tick={{ fill: AXIS_COLOR, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={24}
            />
            <YAxis
              tick={{ fill: AXIS_COLOR, fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => formatCurrency(v).replace("R$", "").replace(/,00$/, "").trim()}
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
            <Line dataKey="previous" name="Mês passado" stroke={AXIS_COLOR} strokeDasharray="5 4" strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="current" name="Este mês" stroke={NEGATIVE} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex gap-4 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: NEGATIVE }} aria-hidden />
          Este mês
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full border-t-2 border-dashed" style={{ borderColor: AXIS_COLOR }} aria-hidden />
          Mês passado
        </span>
      </div>
    </Card>
  )
}
