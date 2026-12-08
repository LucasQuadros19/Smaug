import { Card } from "../ui/Card"
import { getAssetOutstanding } from "../../lib/asset"
import { formatCurrency } from "../../lib/format"
import type { DashboardSummary } from "../../types"

export function WealthOverview({ summary }: { summary: DashboardSummary }) {
  const excluded = summary.playlists_summary.filter((p) => !p.counts_in_net_worth).length
  // Mesma divisão da Evolução: o que você marcou como passivo (moto) e as dívidas ficam à parte.
  const passive = summary.playlists_summary.filter(
    (p) => p.kind === "asset" && p.counts_in_net_worth && (p.as_liability || getAssetOutstanding(p).isLiability),
  )
  const inPassive = passive.reduce((sum, p) => {
    const { outstanding, isLiability } = getAssetOutstanding(p)
    return sum + (isLiability ? outstanding : Math.max(outstanding, 0))
  }, 0)

  const stats: { label: string; value: number; emphasis?: boolean; hint?: string }[] = [
    {
      label: "Patrimônio total",
      value: summary.net_worth,
      emphasis: true,
      hint: "Contas + ativos + passivos + grupos, menos o que é dos sócios",
    },
    { label: "Disponível em contas", value: summary.total_balance, hint: "O que sobra líquido" },
    { label: "Em ativos", value: summary.parked_in_assets - inPassive },
    ...(passive.length ? [{ label: "Em passivos", value: inPassive, hint: "O que você marcou como passivo (moto) e as dívidas" }] : []),
    { label: "Em grupos", value: summary.parked_in_playlists },
    ...(summary.owed_to_partners > 0
      ? [{ label: "A repassar aos sócios", value: -summary.owed_to_partners, hint: "Dinheiro de sócio na sua conta: não é seu" }]
      : []),
  ]

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Onde está o seu dinheiro
        </h3>
        {excluded > 0 && (
          <p className="text-xs text-slate-400">
            {excluded} {excluded === 1 ? "item fora" : "itens fora"} do patrimônio
          </p>
        )}
      </div>
      {/* Muitas colunas só quando há largura: em 1024px os valores saíam cortados. */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0">
            <p className="truncate text-xs text-slate-400" title={stat.hint}>
              {stat.label}
            </p>
            {/* O valor nunca trunca — é o dado, não a decoração. */}
            <p
              className={`font-semibold whitespace-nowrap ${
                stat.value < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-900 dark:text-white"
              } ${stat.emphasis ? "text-lg 2xl:text-xl" : "text-base"}`}
            >
              {formatCurrency(stat.value)}
            </p>
          </div>
        ))}
      </div>
    </Card>
  )
}
