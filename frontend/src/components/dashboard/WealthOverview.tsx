import { Card } from "../ui/Card"
import { currentNativeValue, currentValue, getAssetOutstanding } from "../../lib/asset"
import { formatCurrency, formatMoney, formatUnits } from "../../lib/format"
import type { DashboardSummary, MarketOverview } from "../../types"

/** `showAccounts`: embaixo, quanto há em cada conta e nos ativos em outra moeda (dólar, bitcoin) já em reais. */
export function WealthOverview({
  summary,
  showAccounts = false,
  market,
}: {
  summary: DashboardSummary
  showAccounts?: boolean
  /** Dólar e bitcoin comprados no Mercado também aparecem embaixo, em reais. */
  market?: MarketOverview
}) {
  const excluded = summary.playlists_summary.filter((p) => !p.counts_in_net_worth).length
  // Mesma divisão da Evolução: o que você marcou como passivo (moto) e as dívidas ficam à parte.
  const passive = summary.playlists_summary.filter(
    (p) => p.kind === "asset" && p.counts_in_net_worth && (p.as_liability || getAssetOutstanding(p).isLiability),
  )
  const inPassive = passive.reduce((sum, p) => {
    const { outstanding, isLiability } = getAssetOutstanding(p)
    return sum + (isLiability ? outstanding : Math.max(outstanding, 0))
  }, 0)

  const foreign = summary.playlists_summary.filter(
    (p) => p.kind === "asset" && p.counts_in_net_worth && p.currency !== "BRL",
  )
  const held = (market?.symbols ?? []).filter((m) => m.kind === "crypto" && (m.holding?.quantity ?? 0) > 0)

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
      {showAccounts && (
        <div className="mt-4 border-t border-slate-100 pt-4 dark:border-white/5">
          <p className="mb-2 text-xs text-slate-400">Em cada conta{foreign.length + held.length > 0 && " e em outra moeda"}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
            {summary.accounts_balance.map((account) => (
              <div key={account.id} className="min-w-0 rounded-xl border border-slate-100 px-3 py-2 dark:border-white/5">
                <p className="flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: account.color }} aria-hidden />
                  {account.name}
                </p>
                <p
                  className={`font-semibold whitespace-nowrap ${
                    account.balance < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
                  }`}
                >
                  {account.currency === "BRL" ? formatCurrency(account.balance) : formatMoney(account.native_balance, account.currency)}
                </p>
                {account.currency !== "BRL" && (
                  <p className="truncate text-[11px] text-slate-400">≈ {formatCurrency(account.balance)}</p>
                )}
              </div>
            ))}
            {foreign.map((asset) => (
              <div key={`ativo-${asset.id}`} className="min-w-0 rounded-xl border border-slate-100 px-3 py-2 dark:border-white/5">
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {asset.icon} {asset.name}
                </p>
                <p className="font-semibold whitespace-nowrap text-slate-900 dark:text-white">{formatCurrency(currentValue(asset))}</p>
                <p className="truncate text-[11px] text-slate-400">
                  {formatMoney(Number(currentNativeValue(asset).toFixed(asset.currency === "BTC" ? 7 : 2)), asset.currency)}
                  {asset.rate ? ` · 1 ${asset.currency} = ${formatCurrency(asset.rate)}` : " · sem cotação"}
                </p>
              </div>
            ))}
            {held.map((m) => (
              <div key={`mercado-${m.id}`} className="min-w-0 rounded-xl border border-slate-100 px-3 py-2 dark:border-white/5">
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  ₿ {m.code}
                </p>
                <p className="font-semibold whitespace-nowrap text-slate-900 dark:text-white">
                  {m.holding!.value_brl === null ? "sem cotação" : formatCurrency(m.holding!.value_brl)}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {formatUnits(m.holding!.quantity, m.code, m.kind)}
                  {m.quote && m.rate ? ` · 1 ${m.code} = ${formatCurrency(m.quote.price * m.rate)}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}
