import { useState } from "react"
import { Plus } from "lucide-react"
import { Topbar } from "../components/layout/Topbar"
import { Button } from "../components/ui/Button"
import { Modal } from "../components/ui/Modal"
import { TransactionForm } from "../components/transactions/TransactionForm"
import type { BuyInput } from "../components/transactions/TransferForm"
import { useMarket, useMarketMutations } from "../hooks/useMarket"
import { TransactionFilters } from "../components/transactions/TransactionFilters"
import { TransactionTable } from "../components/transactions/TransactionTable"
import { TransactionsSummary } from "../components/transactions/TransactionsSummary"
import { CategoryBreakdownPanel } from "../components/transactions/CategoryBreakdownPanel"
import { Pagination } from "../components/ui/Pagination"
import { WealthOverview } from "../components/dashboard/WealthOverview"
import { useTransactions, useTransactionMutations } from "../hooks/useTransactions"
import { useDashboardSummary } from "../hooks/useDashboard"
import { useFormSubmit } from "../hooks/useFormSubmit"
import { useSettings } from "../hooks/useMe"
import { currentMonth, formatCurrency, formatDate } from "../lib/format"
import type { Transaction } from "../types"
import type { TransactionFilters as Filters, TransactionInput } from "../api/transactions"
import { useConfirm } from "../components/ui/ConfirmDialog"

export function Transactions() {
  const [filters, setFilters] = useState<Filters>({})
  const [page, setPage] = useState(1)
  const { data: result, isLoading } = useTransactions({ ...filters, page, per_page: 50 })
  const { data: dashboard } = useDashboardSummary(currentMonth())

  // Trocar o filtro invalida a página atual — sempre volta para a primeira.
  const changeFilters = (next: Filters) => {
    setFilters(next)
    setPage(1)
  }

  const transactions = result?.items ?? []
  const period =
    filters.start_date || filters.end_date
      ? `de ${filters.start_date ? formatDate(filters.start_date) : "o início"} a ${filters.end_date ? formatDate(filters.end_date) : "hoje"}`
      : "em todo o período"
  const { create, update, remove, transfer } = useTransactionMutations()
  const { addSymbol, addTrade } = useMarketMutations()
  const { data: market } = useMarket()
  // Compra pela transferência: cria o código no Mercado na primeira vez e registra a compra saindo da conta.
  const buy = async ({ symbol_id, create: novo, ...trade }: BuyInput) => {
    const id = symbol_id ?? (await addSymbol.mutateAsync(novo!)).id
    await addTrade.mutateAsync({ ...trade, symbol_id: id, side: "buy" })
  }
  const ask = useConfirm()
  const { settings } = useSettings()
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Transaction | undefined>()
  const { submit, error, reset } = useFormSubmit(() => setModalOpen(false))

  const openCreate = () => {
    setEditing(undefined)
    reset()
    setModalOpen(true)
  }
  const openEdit = (tx: Transaction) => {
    setEditing(tx)
    reset()
    setModalOpen(true)
  }

  const handleSubmit = (data: TransactionInput) => {
    submit(editing ? update.mutateAsync({ id: editing.id, data }) : create.mutateAsync(data))
  }

  const handleDelete = (tx: Transaction) =>
    ask({
      title: "Excluir lançamento?",
      message: (
        <>
          <strong>{tx.description}</strong> · {formatCurrency(tx.amount)} em {tx.account_name ?? "conta"}
        </>
      ),
      consequences: [
        `O saldo da conta ${tx.type === "income" ? "diminui" : "aumenta"} ${formatCurrency(tx.amount)}.`,
        ...(tx.origin?.undo ? [tx.origin.undo] : []),
        ...(tx.transfer ? ["Faz parte de uma transferência (ou de um Aportei/Vendi da planilha): a outra ponta sai junto."] : []),
      ],
      action: () => remove.mutateAsync(tx.id),
      done: "Lançamento excluído",
    })

  return (
    <>
      <Topbar
        title="Caixa"
        action={
          <Button onClick={openCreate}>
            <Plus size={16} /> Nova transação
          </Button>
        }
      />
      <main className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {dashboard && <WealthOverview summary={dashboard} showAccounts market={market} />}

        <TransactionFilters filters={filters} onChange={changeFilters} />

        {isLoading && !result ? (
          <p className="text-sm text-slate-400">Carregando...</p>
        ) : (
          <>
            <TransactionsSummary totals={result?.totals} />

            {settings.show_category_breakdown && result && result.by_category.length > 0 && (
              <CategoryBreakdownPanel
                items={result.by_category}
                period={period}
                selectedId={filters.category_id}
                onSelect={(id) => changeFilters({ ...filters, category_id: id })}
              />
            )}
            <TransactionTable
              transactions={transactions}
              onEdit={openEdit}
              onDelete={handleDelete}
            />
            {result && (
              <Pagination
                page={result.page}
                pages={result.pages}
                total={result.total}
                perPage={result.per_page}
                onChange={setPage}
                label="lançamentos"
              />
            )}
          </>
        )}
      </main>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Editar transação" : "Nova transação"}
        error={error}
      >
        {editing?.origin && (
          <p className="mb-4 rounded-xl bg-indigo-500/10 px-3 py-2 text-xs text-indigo-700 dark:text-indigo-300">
            Este lançamento veio {editing.origin.label}. Aqui dá para mudar descrição, categoria e observação; valor, conta e
            data mudam {editing.origin.kind === "loan" ? "na tela de Empréstimos (desfazendo o recebimento)" : "no Mercado"}.
          </p>
        )}
        <TransactionForm
          initial={editing}
          onSubmit={handleSubmit}
          onTransfer={(data) => submit(transfer.mutateAsync(data))}
          onBuy={(data) => submit(buy(data))}
          onCancel={() => setModalOpen(false)}
          onDelete={editing ? () => { setModalOpen(false); handleDelete(editing) } : undefined}
          submitting={create.isPending || update.isPending || transfer.isPending || addSymbol.isPending || addTrade.isPending}
        />
      </Modal>
    </>
  )
}
