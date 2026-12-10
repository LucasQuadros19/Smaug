import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Card } from "../ui/Card"
import { useAnalytics } from "../../hooks/useTransactions"
import { useTheme } from "../../context/ThemeContext"
import { addDays, ddmm, formatCurrency, formatDate, monthStartOf, todayISO } from "../../lib/format"
import { AXIS_COLOR, GRID_COLOR, NEGATIVE, POSITIVE, seriesColor } from "../../lib/chartTheme"

type Row = {
  day: string
  income: number
  expense: number
  totalIn: number | null
  totalOut: number | null
  left: number | null
}

function DayTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null
  const row: Row = payload[0].payload
  const line = (label: string, value: number, strong = false) => (
    <p className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
      {label}
      <span className={strong ? "font-semibold tabular-nums text-slate-800 dark:text-slate-100" : "tabular-nums"}>
        {formatCurrency(value)}
      </span>
    </p>
  )
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-white/10 dark:bg-[#161923]">
      <p className="mb-1 font-medium text-slate-600 dark:text-slate-300">{formatDate(row.day)}</p>
      {line("Entrou no dia", row.income)}
      {line("Saiu no dia", row.expense)}
      {row.left !== null && (
        <div className="mt-1.5 border-t border-slate-100 pt-1.5 dark:border-white/5">
          {line("Entrou até o dia", row.totalIn!)}
          {line("Saiu até o dia", row.totalOut!)}
          {line("Sobrando", row.left, true)}
        </div>
      )}
    </div>
  )
}

/** Cada dia do mês: o que entrou e saiu no dia (barras) e o somado até ali (linhas). */
export function DayByDayChart({ startDay }: { startDay: number }) {
  const [shift, setShift] = useState(0)
  const { theme } = useTheme()
  const leftColor = seriesColor(0, theme === "dark")
  const today = todayISO()
  const start = monthStartOf(today, startDay, shift)
  const end = addDays(monthStartOf(today, startDay, shift + 1), -1)
  const { data } = useAnalytics("day", today, startDay, { from: start, to: end })

  const rows: Row[] = []
  let totalIn = 0
  let totalOut = 0
  for (const p of data?.start === start ? data.periods : []) {
    totalIn += p.income
    totalOut += p.expense
    const past = p.period <= today
    rows.push({
      day: p.period,
      income: p.income,
      expense: p.expense,
      totalIn: past ? totalIn : null,
      totalOut: past ? totalOut : null,
      left: past ? totalIn - totalOut : null,
    })
  }
  const last = [...rows].reverse().find((r) => r.left !== null)
  const legend = [
    { label: "Entrou", color: POSITIVE },
    { label: "Saiu", color: NEGATIVE },
    { label: "Sobrando", color: leftColor },
  ]

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Dia a dia do mês</h3>
          <p className="mt-1 text-xs text-slate-400">
            Barras: o que entrou e saiu em cada dia · linhas: o somado até ali
          </p>
        </div>
        <div className="flex items-center gap-1 text-sm text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => setShift(shift - 1)}
            aria-label="Mês anterior"
            className="rounded-md p-1 hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="tabular-nums">
            {ddmm(start)} a {formatDate(end)}
          </span>
          <button
            type="button"
            onClick={() => setShift(shift + 1)}
            disabled={shift >= 0}
            aria-label="Próximo mês"
            className="rounded-md p-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-white/5"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      <div className="my-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
        <span>
          Entrou: <b className="font-semibold text-emerald-600 dark:text-emerald-400">{formatCurrency(last?.totalIn ?? 0)}</b>
        </span>
        <span>
          Saiu: <b className="font-semibold text-rose-600 dark:text-rose-400">{formatCurrency(last?.totalOut ?? 0)}</b>
        </span>
        <span>
          Sobrando{shift === 0 ? " até hoje" : ""}:{" "}
          <b className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(last?.left ?? 0)}</b>
        </span>
      </div>

      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ left: 0, right: 8, top: 10 }} barGap={1}>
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
              tickFormatter={(v) => formatCurrency(v).replace(/R\$\s?/, "").replace(/,00$/, "")}
              width={70}
            />
            <Tooltip content={<DayTooltip />} cursor={{ fill: GRID_COLOR, fillOpacity: 0.08 }} />
            <Bar dataKey="income" fill={POSITIVE} fillOpacity={0.35} maxBarSize={8} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="expense" fill={NEGATIVE} fillOpacity={0.35} maxBarSize={8} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            <Line dataKey="totalIn" stroke={POSITIVE} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="totalOut" stroke={NEGATIVE} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="left" stroke={leftColor} strokeWidth={2.5} dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex gap-4 text-xs text-slate-500 dark:text-slate-400">
        {legend.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: item.color }} aria-hidden />
            {item.label}
          </span>
        ))}
      </div>
    </Card>
  )
}
