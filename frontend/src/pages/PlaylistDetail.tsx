import { useState } from "react"
import { ArrowLeft, HandCoins, Pencil, Plus } from "lucide-react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { Topbar } from "../components/layout/Topbar"
import { Button } from "../components/ui/Button"
import { Card } from "../components/ui/Card"
import { Modal } from "../components/ui/Modal"
import { TransactionForm } from "../components/transactions/TransactionForm"
import { TransactionTable } from "../components/transactions/TransactionTable"
import { PlaylistForm } from "../components/playlists/PlaylistForm"
import { AssetForm } from "../components/playlists/AssetForm"
import { DebtForm } from "../components/playlists/DebtForm"
import { ExpectationsSection } from "../components/playlists/ExpectationsSection"
import { PositionTimeline } from "../components/playlists/PositionTimeline"
import { ShoppingListSection } from "../components/shopping/ShoppingListSection"
import { usePlaylist, usePlaylistMutations } from "../hooks/usePlaylists"
import { usePositionHistory } from "../hooks/usePositionHistory"
import { useTransactions, useTransactionMutations } from "../hooks/useTransactions"
import { useFormSubmit } from "../hooks/useFormSubmit"
import { formatCurrency } from "../lib/format"
import { getAssetOutstanding, getTotalInvested, isDeclaredValue } from "../lib/asset"
import type { Transaction } from "../types"
import type { TransactionInput } from "../api/transactions"
import type { PlaylistInput } from "../api/playlists"
import { useConfirm } from "../components/ui/ConfirmDialog"

export function PlaylistDetail() {
  const { id } = useParams()
  const playlistId = Number(id)
  const navigate = useNavigate()

  const { data: playlist, isLoading: loadingPlaylist } = usePlaylist(playlistId)
  const { data: history } = usePositionHistory(playlistId)
  const { data: txPage, isLoading: loadingTx } = useTransactions({
    playlist_id: playlistId,
    per_page: 100,
  })
  const transactions = txPage?.items
  const { create, update, remove } = useTransactionMutations()
  const { update: updatePlaylist, remove: removePlaylist, adjustDebt } = usePlaylistMutations()
  const ask = useConfirm()

  const [txModalOpen, setTxModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState<Transaction | undefined>()
  const txForm = useFormSubmit(() => setTxModalOpen(false))

  const [editPlaylistOpen, setEditPlaylistOpen] = useState(false)
  const playlistForm = useFormSubmit(() => setEditPlaylistOpen(false))

  const [debtOpen, setDebtOpen] = useState(false)
  const debtForm = useFormSubmit(() => setDebtOpen(false))

  if (loadingPlaylist || !playlist) {
    return (
      <>
        <Topbar title="Grupo" />
        <main className="flex-1 p-4 sm:p-6">
          <p className="text-sm text-slate-400">Carregando...</p>
        </main>
      </>
    )
  }

  const openCreateTx = () => {
    setEditingTx(undefined)
    txForm.reset()
    setTxModalOpen(true)
  }
  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx)
    txForm.reset()
    setTxModalOpen(true)
  }
  const handleSubmitTx = (data: TransactionInput) => {
    txForm.submit(
      editingTx ? update.mutateAsync({ id: editingTx.id, data }) : create.mutateAsync(data)
    )
  }
  const handleDeleteTx = (tx: Transaction) =>
    ask({
      title: "Excluir lançamento?",
      message: `"${tx.description}" sai do caixa.`,
      consequences: [
        `O saldo da conta ${tx.type === "income" ? "diminui" : "aumenta"} e o valor desta posição muda.`,
        ...(tx.origin?.undo ? [tx.origin.undo] : []),
        ...(tx.transfer ? ["Faz parte de um Aportei/Vendi/Transferir da planilha: a outra ponta sai junto."] : []),
      ],
      action: () => remove.mutateAsync(tx.id),
      done: "Lançamento excluído",
    })

  const handleSubmitPlaylist = (data: PlaylistInput) => {
    playlistForm.submit(updatePlaylist.mutateAsync({ id: playlist.id, data }))
  }

  const isAsset = playlist.kind === "asset"
  const listPath = isAsset ? "/ativos" : "/grupos"

  const handleDeletePlaylist = () =>
    ask({
      title: `Excluir ${isAsset ? "ativo" : "grupo"}?`,
      message: `"${playlist.name}" será apagado.`,
      consequences: [
        "Os lançamentos continuam no caixa; só deixam de estar marcados aqui.",
        "Os valores dele saem da Evolução. Se ainda contar no patrimônio, desligue \"Contar no patrimônio\" antes de excluir.",
      ],
      action: async () => {
        await removePlaylist.mutateAsync(playlist.id)
        navigate(listPath)
      },
      done: isAsset ? "Ativo excluído" : "Grupo excluído",
    })

  const { outstanding, isProfit, isLiability, profit } = getAssetOutstanding(playlist)
  const declarado = isDeclaredValue(playlist)
  const isDebt = isAsset && playlist.asset_type === "debt" && !playlist.auto_source

  return (
    <>
      <Topbar
        title={`${playlist.icon} ${playlist.name}`}
        action={
          <div className="flex items-center gap-2">
            {isDebt && (
              <Button
                variant="secondary"
                onClick={() => {
                  debtForm.reset()
                  setDebtOpen(true)
                }}
              >
                <HandCoins size={16} /> Pagamento / aumento
              </Button>
            )}
            {playlist.auto_source ? (
              <Button variant="secondary" onClick={() => navigate(playlist.auto_source === "loans" ? "/emprestimos" : "/mercado")}>
                Lançar em {playlist.auto_source === "loans" ? "Empréstimos" : "Mercado"}
              </Button>
            ) : (
              <Button onClick={openCreateTx}>
                <Plus size={16} /> Nova entrada
              </Button>
            )}
          </div>
        }
      />
      <main className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
        <Link
          to={listPath}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft size={14} /> Voltar para {isAsset ? "ativos" : "grupos"}
        </Link>

        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              {playlist.description && (
                <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
                  {playlist.description}
                </p>
              )}
              <div className="flex flex-wrap gap-6">
                <div>
                  <p className="text-xs text-slate-400">
                    {isProfit
                      ? "Lucro realizado"
                      : isLiability
                        ? "Dívida"
                        : declarado
                          ? "Valor de mercado"
                          : isAsset
                            ? "Em aberto"
                            : "Valor parado aqui"}
                  </p>
                  <p
                    className={`text-2xl font-semibold ${
                      isProfit
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isLiability
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {formatCurrency(isProfit ? profit : outstanding)}
                  </p>
                </div>
                {/* Em valor declarado, "aportado/recebido" não descreve nada:
                    o que existe é quanto a coisa já custou e quanto rendeu. */}
                <div>
                  <p className="text-xs text-slate-400">
                    {declarado ? "Já gastei com ela" : isDebt ? "Já pago" : "Aportado"}
                  </p>
                  <p
                    className={`text-lg font-medium ${
                      declarado
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {formatCurrency(declarado || isDebt ? (playlist.total_out ?? 0) : getTotalInvested(playlist))}
                  </p>
                  {!declarado && !isDebt && playlist.opening_value > 0 && (
                    <p className="text-[11px] text-slate-400">
                      inclui {formatCurrency(playlist.opening_value)} declarado
                    </p>
                  )}
                  {declarado && (
                    <p className="text-[11px] text-slate-400">não altera o valor</p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-400">
                    {declarado ? "Já rendeu" : isDebt ? "Aumentou" : "Recebido"}
                  </p>
                  <p
                    className={`text-lg font-medium ${
                      isDebt ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatCurrency(playlist.total_in ?? 0)}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  playlistForm.reset()
                  setEditPlaylistOpen(true)
                }}
              >
                <Pencil size={15} /> Editar
              </Button>
              <Button variant="danger" onClick={handleDeletePlaylist}>
                Excluir
              </Button>
            </div>
          </div>
        </Card>

        {history && <PositionTimeline history={history} />}

        {isAsset && <ExpectationsSection playlistId={playlist.id} />}

        <ShoppingListSection playlistId={playlist.id} />

        {loadingTx ? (
          <p className="text-sm text-slate-400">Carregando...</p>
        ) : (
          <TransactionTable
            transactions={transactions ?? []}
            onEdit={openEditTx}
            onDelete={handleDeleteTx}
            showPlaylist={false}
          />
        )}
      </main>

      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title={editingTx ? "Editar entrada" : "Nova entrada"}
        error={txForm.error}
      >
        <TransactionForm
          initial={editingTx}
          lockedPlaylistId={playlist.id}
          onSubmit={handleSubmitTx}
          onCancel={() => setTxModalOpen(false)}
          onDelete={editingTx ? () => { setTxModalOpen(false); handleDeleteTx(editingTx) } : undefined}
          submitting={create.isPending || update.isPending}
        />
      </Modal>

      <Modal open={debtOpen} onClose={() => setDebtOpen(false)} title={`Dívida: ${playlist.name}`} error={debtForm.error}>
        <DebtForm
          owed={Math.max(-outstanding, 0)}
          onSubmit={(data) => debtForm.submit(adjustDebt.mutateAsync({ id: playlist.id, data }))}
          onCancel={() => setDebtOpen(false)}
          submitting={adjustDebt.isPending}
        />
      </Modal>

      <Modal
        open={editPlaylistOpen}
        onClose={() => setEditPlaylistOpen(false)}
        title={isAsset ? "Editar ativo" : "Editar grupo"}
        error={playlistForm.error}
      >
        {isAsset ? (
          <AssetForm
            initial={playlist}
            onSubmit={handleSubmitPlaylist}
            onCancel={() => setEditPlaylistOpen(false)}
            submitting={updatePlaylist.isPending}
          />
        ) : (
          <PlaylistForm
            initial={playlist}
            onSubmit={handleSubmitPlaylist}
            onCancel={() => setEditPlaylistOpen(false)}
            submitting={updatePlaylist.isPending}
          />
        )}
      </Modal>
    </>
  )
}
