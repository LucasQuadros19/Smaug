import { Card } from "../ui/Card"
import { formatCurrency } from "../../lib/format"

/** Somas de todo o filtro (vindas do servidor), não só da página visível. */
export function TransactionsSummary({
  totals = { income: 0, expense: 0, transfers: 0 },
}: {
  totals?: { income: number; expense: number; transfers: number }
}) {
  const { income, expense, transfers } = totals

  return (
    <Card className="flex flex-wrap gap-6">
      <div>
        <p className="text-xs text-slate-400">Entradas</p>
        <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
          +{formatCurrency(income)}
        </p>
      </div>
      <div>
        <p className="text-xs text-slate-400">Saídas</p>
        <p className="text-lg font-semibold text-rose-600 dark:text-rose-400">
          -{formatCurrency(expense)}
        </p>
      </div>
      <div>
        <p className="text-xs text-slate-400" title="Resultado das linhas do filtro. Não é o saldo das contas, que soma também o saldo inicial de cada uma.">
          Entradas − saídas
        </p>
        <p
          className={`text-lg font-semibold ${
            income - expense >= 0
              ? "text-slate-900 dark:text-white"
              : "text-rose-600 dark:text-rose-400"
          }`}
        >
          {formatCurrency(income - expense)}
        </p>
      </div>
      {transfers !== 0 && (
        <div>
          <p className="text-xs text-slate-400">Transferências (grupos/ativos)</p>
          <p className="text-lg font-semibold text-indigo-600 dark:text-indigo-400">
            {formatCurrency(transfers)}
          </p>
        </div>
      )}
    </Card>
  )
}
