import { useState } from "react"
import clsx from "clsx"
import { Button } from "../ui/Button"
import { Input, Label, Select } from "../ui/Input"
import { ColorPicker } from "../ui/ColorPicker"
import { IconPicker } from "../ui/IconPicker"
import { Toggle } from "../ui/Toggle"
import { SegmentedControl } from "../ui/SegmentedControl"
import { useBrlAccounts } from "../../hooks/useAccounts"
import { formatCurrency, formatRate, todayISO } from "../../lib/format"
import { currentNativeValue } from "../../lib/asset"
import { useRates } from "../../hooks/useDashboard"
import { ASSET_TYPES, CURRENCIES } from "../../lib/constants"
import type { AssetType, Currency, Playlist } from "../../types"
import type { PlaylistInput } from "../../api/playlists"

export interface AssetInitialEntry {
  account_id: number
  amount: number
  date: string
}

type ValueSource = "declare" | "account"
/** De onde vem o valor: digitado à mão ou ligado a outra tela. */
type Origin = "manual" | "loans" | "market"

export function AssetForm({
  initial,
  onSubmit,
  onCancel,
  submitting,
}: {
  initial?: Playlist
  onSubmit: (data: PlaylistInput, initialEntry?: AssetInitialEntry) => void
  onCancel: () => void
  submitting: boolean
}) {
  const [name, setName] = useState(initial?.name ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [color, setColor] = useState(initial?.color ?? "#f59e0b")
  const [icon, setIcon] = useState(initial?.icon ?? "🤝")
  const [countsInNetWorth, setCountsInNetWorth] = useState(initial?.counts_in_net_worth ?? true)
  const [asLiability, setAsLiability] = useState(initial?.as_liability ?? false)
  const [origin, setOrigin] = useState<Origin>(initial?.auto_source ?? "manual")
  const fromLoans = origin !== "manual"
  const [assetType, setAssetType] = useState<AssetType>(initial?.asset_type ?? "investment")
  const [source, setSource] = useState<ValueSource>("declare")
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? "BRL")
  // Automática mostra o valor que vem da origem; as outras, quanto valem agora
  // (com aportes e retornos) na moeda delas — o mesmo número das outras telas.
  const shownValue = initial?.auto_source
    ? initial.opening_value
    : initial && Number(currentNativeValue(initial).toFixed(initial.currency === "BTC" ? 8 : 2))
  // Dívida vale negativo: o campo mostra assim, senão ficava vazio e salvar zerava a dívida.
  const initialAmount = shownValue ? String(shownValue) : ""
  const [amount, setAmount] = useState(initialAmount)
  const [accountId, setAccountId] = useState(0)
  const [date, setDate] = useState(todayISO())

  const { data: accounts } = useBrlAccounts()
  const { data: rates } = useRates()
  const isCreating = !initial
  const value = Number(amount) || 0
  const foreign = currency !== "BRL"
  const rate = rates?.[currency]?.rate

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        // Em outra moeda o valor é sempre declarado: a conta é em reais.
        const declaring = !isCreating || source === "declare" || foreign
        const playlistData: PlaylistInput = {
          name,
          description: description || null,
          color,
          icon,
          kind: "asset",
          counts_in_net_worth: countsInNetWorth,
          as_liability: asLiability,
          // Editando, o valor é "quanto vale agora": o backend desconta os lançamentos.
          // Só vai se você mudou o campo: editar o nome não mexe no valor.
          ...(isCreating
            ? { opening_value: declaring ? value : 0 }
            : fromLoans || amount === initialAmount
              ? {}
              : { value }),
          currency: fromLoans ? "BRL" : currency,
          auto_source: origin === "manual" ? null : origin,
          asset_type: assetType,
        }
        const initialEntry =
          isCreating && !foreign && source === "account" && value > 0 && accountId
            ? { account_id: accountId, amount: value, date }
            : undefined
        onSubmit(playlistData, initialEntry)
      }}
      className="space-y-4"
    >
      <div>
        <Label>Nome</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex: Empréstimo - João, Moto, Obra Rua X..."
          required
        />
      </div>
      <div>
        <Label>Descrição (opcional)</Label>
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Do que se trata"
        />
      </div>
      <div>
        <Label>Tipo</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(ASSET_TYPES) as AssetType[]).map((t) => {
            const tipo = ASSET_TYPES[t]
            return (
              <button
                key={t}
                type="button"
                onClick={() => setAssetType(t)}
                title={tipo.hint}
                className={clsx(
                  "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition-colors",
                  assetType === t
                    ? "border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300"
                    : "border-slate-200 text-slate-500 hover:border-slate-300 dark:border-white/10 dark:text-slate-400 dark:hover:border-white/20"
                )}
              >
                <span className="text-base">{tipo.icon}</span>
                {tipo.label}
              </button>
            )
          })}
        </div>
        {/* A diferença que mais importa, dita sem jargão. */}
        <p className="mt-1.5 text-xs text-slate-400">
          {ASSET_TYPES[assetType].mode === "declarado"
            ? "O valor é uma cotação sua (FIPE, avaliação). Os lançamentos aqui dentro são gastos e receitas de verdade: saem da conta e contam no mês, sem mexer no valor."
            : "O valor é o dinheiro aplicado: lançar uma saída aumenta a posição (aporte) e uma entrada diminui (retorno). Não conta como gasto do mês — é patrimônio mudando de forma."}
        </p>
      </div>

      <div>
        <Label>Ícone</Label>
        <IconPicker value={icon} onChange={setIcon} />
      </div>
      <div>
        <Label>Cor</Label>
        <ColorPicker value={color} onChange={setColor} />
      </div>

      <Toggle
        checked={countsInNetWorth}
        onChange={setCountsInNetWorth}
        label="Contar no patrimônio total"
        hint="Ligado para coisas que você recupera: empréstimo a receber, moto que pode ser vendida, investimento. Desligue se o dinheiro simplesmente foi embora."
      />

      {assetType !== "debt" && (
        <Toggle
          checked={asLiability}
          onChange={setAsLiability}
          label="Mostrar como passivo na Evolução"
          hint="Para o que não é dinheiro na mão, como uma moto: na Evolução fica à direita, em Total em passivos. Dívidas já ficam lá sozinhas."
        />
      )}

      <div>
        <Label>Origem do valor</Label>
        <SegmentedControl<Origin>
          ariaLabel="Origem do valor"
          value={origin}
          onChange={setOrigin}
          options={
            origin === "market"
              ? [{ value: "market", label: "Mercado (automático)" }]
              : origin === "loans"
                ? [{ value: "loans", label: "Empréstimos (automático)" }]
                : [{ value: "manual", label: "Digitado" }]
          }
        />
        <p className="mt-1.5 text-xs text-slate-400">
          {origin === "manual"
            ? "Você digita o valor (ou registra na Evolução). Não muda sozinho."
            : origin === "loans"
              ? "Ligada sozinha à tela de Empréstimos: vale a sua parte nos empréstimos em aberto. As saídas e os retornos dos empréstimos viram patrimônio, não gasto."
              : "É a posição do Mercado: vale tudo o que você tem lá, pela cotação de agora. Criada sozinha."}
        </p>
      </div>

      <div
        className={
          fromLoans
            ? "space-y-4 rounded-xl border border-slate-100 p-3 opacity-50 dark:border-white/5"
            : "space-y-4 rounded-xl border border-slate-100 p-3 dark:border-white/5"
        }
      >
        {!fromLoans && (
          <div>
            <Label>Moeda em que você acompanha</Label>
            <Select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
              {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
                <option key={c} value={c}>
                  {CURRENCIES[c]}
                </option>
              ))}
            </Select>
            {foreign && (
              <p className="mt-1.5 text-xs text-slate-400">
                O valor fica em {currency} e entra no patrimônio convertido pela cotação do momento,
                atualizada a cada minuto.
              </p>
            )}
          </div>
        )}

        <div>
          <Label>
            {fromLoans
              ? `Valor (vem ${origin === "loans" ? "dos Empréstimos" : "do Mercado"})`
              : `Quanto vale esse ativo${foreign ? ` (em ${currency})` : ""}`}
          </Label>
          <Input
            type="number"
            step={currency === "BTC" ? "0.00000001" : "0.01"}
            min={assetType === "debt" || value < 0 ? undefined : "0"}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            readOnly={fromLoans}
          />
          {!isCreating && !fromLoans && initialAmount !== "" && (
            amount === "0" ? (
              <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                Ao salvar, {initial?.name} vai a zero sem nenhum lançamento no Caixa: as contas não mudam. Use quando a
                dívida já foi paga ou o bem já saiu.{" "}
                <button type="button" onClick={() => setAmount(initialAmount)} className="font-medium underline">
                  Desfazer
                </button>
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setAmount("0")}
                className="mt-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Zerar (já foi pago ou vendido, sem mexer no Caixa)
              </button>
            )
          )}
          {foreign && !fromLoans && (
            <p className="mt-1 text-xs text-slate-400">
              {rate
                ? `≈ ${formatCurrency(value * rate)} · 1 ${currency} = ${formatRate(rate)}`
                : "Sem cotação no momento — o valor em reais aparece quando a internet voltar."}
            </p>
          )}
        </div>

        {isCreating && !fromLoans && !foreign && (
          <>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
              {(["declare", "account"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSource(s)}
                  className={clsx(
                    "rounded-lg px-2 py-2 text-sm font-medium transition-colors",
                    source === s ? "bg-indigo-600 text-white" : "text-slate-500 dark:text-slate-400"
                  )}
                >
                  {s === "declare" ? "Já tenho isso" : "Sai da conta agora"}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              {source === "declare"
                ? "O ativo entra no patrimônio pelo valor informado e nenhuma conta é debitada — você já tinha isso antes."
                : "O valor é debitado da conta escolhida, como uma saída de dinheiro de verdade acontecendo agora."}
            </p>
          </>
        )}

        {isCreating && !fromLoans && !foreign && source === "account" && (
          <>
            <div>
              <Label>Sai de qual conta</Label>
              <Select value={accountId} onChange={(e) => setAccountId(Number(e.target.value))}>
                <option value={0}>Selecione</option>
                {accounts?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Data</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </>
        )}

        {!isCreating && (
          <p className="text-xs text-slate-400">
            Esse é o valor declarado do ativo (o que já era seu). Aportes feitos depois entram como
            lançamentos e são somados por cima.
          </p>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={
            submitting || (isCreating && !foreign && source === "account" && value > 0 && !accountId)
          }
        >
          {initial ? "Salvar" : "Criar ativo"}
        </Button>
      </div>
    </form>
  )
}
