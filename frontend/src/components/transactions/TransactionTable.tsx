import { ArrowUpRight, Link2, Pencil, Trash2 } from "lucide-react"
import { Link } from "react-router-dom"
import { Card } from "../ui/Card"
import { Badge } from "../ui/Badge"
import { formatCurrency, formatDate, formatMoney } from "../../lib/format"
import { getAmountColorClass } from "../../lib/transactionDisplay"
import type { Transaction } from "../../types"

export function TransactionTable({
  transactions,
  onEdit,
  onDelete,
  showPlaylist = true,
}: {
  transactions: Transaction[]
  onEdit: (tx: Transaction) => void
  onDelete: (tx: Transaction) => void
  showPlaylist?: boolean
}) {
  if (transactions.length === 0) {
    return (
      <Card>
        <p className="py-8 text-center text-sm text-slate-400">Nenhuma transação encontrada.</p>
      </Card>
    )
  }

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-xs text-slate-400 dark:border-white/5">
            <th className="px-5 py-3 font-medium">Descrição</th>
            <th className="px-5 py-3 font-medium">Categoria</th>
            <th className="px-5 py-3 font-medium">Conta</th>
            {showPlaylist && <th className="px-5 py-3 font-medium">Grupo</th>}
            <th className="px-5 py-3 font-medium">Data</th>
            <th className="px-5 py-3 text-right font-medium">Valor</th>
            <th className="px-5 py-3" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
          {transactions.map((tx) => (
            <tr key={tx.id} className="group">
              <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-100">
                {tx.description}
                {tx.origin && (
                  <span className="mt-0.5 flex items-center gap-1 text-[11px] font-normal text-indigo-600 dark:text-indigo-400">
                    <Link2 size={11} /> {tx.origin.label}
                  </span>
                )}
              </td>
              <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                {tx.category ? `${tx.category.icon} ${tx.category.name}` : "—"}
              </td>
              <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{tx.account_name ?? "—"}</td>
              {showPlaylist && (
                <td className="px-5 py-3">
                  {tx.playlist ? (
                    <Badge color={tx.playlist.color}>
                      {tx.playlist.icon} {tx.playlist.name}
                    </Badge>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
              )}
              <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{formatDate(tx.date)}</td>
              <td className={`px-5 py-3 text-right font-semibold ${getAmountColorClass(tx)}`}>
                {tx.type === "income" ? "+" : "-"}
                {tx.currency === "BRL" ? formatCurrency(tx.amount) : formatMoney(tx.amount, tx.currency)}
                {tx.currency !== "BRL" && (
                  <span className="block text-[11px] font-normal text-slate-400">≈ {formatCurrency(tx.amount_brl)}</span>
                )}
              </td>
              <td className="px-5 py-3">
                <div className="flex justify-end gap-1">
                  <button
                    onClick={() => onEdit(tx)}
                    aria-label="Editar lançamento"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5 dark:hover:text-slate-200"
                  >
                    <Pencil size={15} />
                  </button>
                  {tx.origin && (
                    <Link
                      to={tx.origin.link}
                      title={`Abrir ${tx.origin.kind === "loan" ? "Empréstimos" : "Mercado"}`}
                      aria-label={`Abrir ${tx.origin.kind === "loan" ? "Empréstimos" : "Mercado"}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/5 dark:hover:text-indigo-400"
                    >
                      <ArrowUpRight size={15} />
                    </Link>
                  )}
                  <button
                    onClick={() => onDelete(tx)}
                    aria-label="Excluir lançamento"
                    title="Excluir lançamento"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}
