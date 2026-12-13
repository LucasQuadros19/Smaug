import { useState } from "react"
import { Button } from "../ui/Button"
import { Input, Label } from "../ui/Input"
import { useAccountsAt } from "../../hooks/useAccounts"
import { useRates } from "../../hooks/useDashboard"
import { formatCurrency, formatRate, todayISO } from "../../lib/format"
import type { Account, Currency, CurrentSnapshot, Playlist } from "../../types"
import type { SnapshotInput } from "../../api/snapshots"

export function SnapshotForm({
  current,
  positions,
  accounts,
  onSubmit,
  onCancel,
  submitting,
}: {
  current?: CurrentSnapshot
  positions: Playlist[]
  accounts: Account[]
  onSubmit: (data: SnapshotInput) => void
  onCancel: () => void
  submitting: boolean
}) {
  const [date, setDate] = useState(todayISO())
  const [inflow, setInflow] = useState("")
  const [notes, setNotes] = useState("")
  const [values, setValues] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    // O valor de agora, o mesmo das outras telas (com aportes e retornos), na
    // moeda de cada posição (US$ para quem acompanha em dólar).
    for (const p of positions) {
      const id = String(p.id)
      initial[`p${p.id}`] = String(
        current?.native[id] ?? current?.positions[id] ?? (p.auto_source ? p.opening_value : p.native_value)
      )
    }
    return initial
  })

  // Contas vêm com o saldo do dia escolhido: registrar o passado não pode
  // apagar o que entrou e saiu depois. Trocar a data recarrega esses saldos.
  const balancesAt = useAccountsAt(date)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  if (balancesAt.data && loadedFor !== date) {
    setLoadedFor(date)
    setValues((prev) => {
      const next = { ...prev }
      for (const a of balancesAt.data) next[`a${a.id}`] = String(a.balance ?? 0)
      return next
    })
  }
  const balancesReady = loadedFor === date

  const setValue = (key: string, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  const inBrl = (p: Playlist) => (Number(values[`p${p.id}`]) || 0) * (p.rate ?? 0)
  const invested = positions.reduce((sum, p) => sum + inBrl(p), 0)
  // Conta em outra moeda é digitada na moeda dela; o total soma em reais pela cotação de agora.
  const { data: rates } = useRates()
  const cash = accounts.reduce(
    (sum, a) => sum + (Number(values[`a${a.id}`]) || 0) * (a.currency === "BRL" ? 1 : (rates?.[a.currency as Currency]?.rate ?? 0)),
    0,
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({
          date,
          inflow: Number(inflow) || 0,
          notes: notes || null,
          entries: [
            ...positions.map((p) => ({
              playlist_id: p.id,
              value: Number(values[`p${p.id}`]) || 0,
            })),
            ...accounts.map((a) => ({
              account_id: a.id,
              value: Number(values[`a${a.id}`]) || 0,
            })),
          ],
        })
      }}
      className="space-y-4"
    >
      <p className="text-xs text-slate-400">
        As posições vêm com o valor atual e as contas com o saldo do dia escolhido. Ajuste o que
        mudou e salve: vira uma linha nova no histórico e o valor muda também nos Ativos e no
        Dashboard. Zerar um ativo lança nele uma saída de 100% "Editado à força".
      </p>
      {balancesAt.isError && (
        <p className="text-xs text-rose-500">Não deu para carregar os saldos desse dia. Tente de novo.</p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Data</Label>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </div>
        <div>
          <Label>Entrada (opcional)</Label>
          <Input
            type="number"
            step="0.01"
            value={inflow}
            onChange={(e) => setInflow(e.target.value)}
            placeholder="0,00"
          />
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-100 p-3 dark:border-white/5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Posições</p>
        <div className="grid grid-cols-2 gap-3">
          {positions.map((position) => (
            <div key={position.id}>
              <Label>
                {position.icon} {position.name}
                {position.currency !== "BRL" && ` (${position.currency})`}
              </Label>
              <Input
                type="number"
                step={position.currency === "BTC" ? "0.00000001" : "0.01"}
                value={values[`p${position.id}`] ?? ""}
                onChange={(e) => setValue(`p${position.id}`, e.target.value)}
                readOnly={Boolean(position.auto_source)}
                className={position.auto_source ? "cursor-not-allowed opacity-60" : undefined}
              />
              {position.auto_source && (
                <p className="mt-1 text-[11px] text-slate-400">
                  vem da tela de {position.auto_source === "loans" ? "Empréstimos" : "Mercado"}
                </p>
              )}
              {position.currency !== "BRL" && (
                <p className="mt-1 text-[11px] text-slate-400">
                  {position.rate
                    ? `≈ ${formatCurrency(inBrl(position))} · 1 ${position.currency} = ${formatRate(position.rate)}`
                    : "sem cotação no momento"}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-100 p-3 dark:border-white/5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Dinheiro disponível {date !== todayISO() && "nesse dia"}
        </p>
        <div className="grid grid-cols-2 gap-3">
          {accounts.map((account) => (
            <div key={account.id}>
              <Label>
                {account.name}
                {account.currency !== "BRL" && ` (${account.currency})`}
              </Label>
              <Input
                type="number"
                step="0.01"
                value={values[`a${account.id}`] ?? ""}
                onChange={(e) => setValue(`a${account.id}`, e.target.value)}
                disabled={!balancesReady}
              />
            </div>
          ))}
        </div>
      </div>

      <div>
        <Label>Observação (opcional)</Label>
        <Input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ex: ajustes de preço, bitcoin a 69k..."
        />
      </div>

      <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-white/[0.03]">
        <div>
          <p className="text-xs text-slate-400">Investido</p>
          <p className="font-semibold text-slate-900 dark:text-white">
            {formatCurrency(invested)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Disponível</p>
          <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(cash)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400">Patrimônio</p>
          <p className="font-semibold text-indigo-600 dark:text-indigo-400">
            {formatCurrency(invested + cash)}
          </p>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting || !balancesReady}>
          Salvar registro
        </Button>
      </div>
    </form>
  )
}
