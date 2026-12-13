import { useState } from "react"
import { Link } from "react-router-dom"
import { Button } from "../ui/Button"
import { Input, Label, Select } from "../ui/Input"
import { useAccounts } from "../../hooks/useAccounts"
import { useMarket } from "../../hooks/useMarket"
import { useRates } from "../../hooks/useDashboard"
import { formatMoney, formatUnits, todayISO } from "../../lib/format"
import type { TransferInput } from "../../api/transactions"
import type { Currency, MarketKind } from "../../types"

/** Comprar ação ou cripto no Mercado, saindo de uma conta em reais. */
export type BuyInput = {
  symbol_id?: number
  /** Ainda não está no Mercado: cria antes de comprar. */
  create?: { code: string; kind: MarketKind }
  quantity: number
  /** Quanto pagou em reais. */
  total: number
  /** A cotação mostrada, em reais por unidade. */
  market_price?: number
  date: string
  account_id: number
  notes: string | null
}

// Aparece enquanto o bitcoin ainda não está no Mercado; a cotação vem da mesma fonte das contas.
const BTC_SHORTCUT = "n:crypto:BTC"

const timeOf = (iso: string | null | undefined) =>
  iso ? new Date(iso.includes("T") ? iso : iso.replace(" ", "T")).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null

/** Cotação com casas suficientes: 1 PYG = R$ 0,000734 não pode virar R$ 0,00. */
const formatQuote = (value: number, currency: string) =>
  value >= 0.1
    ? formatMoney(value, currency)
    : new Intl.NumberFormat("pt-BR", { style: "currency", currency, maximumFractionDigits: 6 }).format(value)

/**
 * Transferir entre contas, trocar de moeda (Pix → Dólar, Dólar → Euro) ou comprar no Mercado.
 * Na troca e na compra é como numa corretora: você diz quanto quer, vê a cotação e o total, e confirma.
 */
export function TransferForm({
  defaultFrom,
  onTransfer,
  onBuy,
  onCancel,
  submitting,
}: {
  defaultFrom: number
  onTransfer: (data: TransferInput) => void
  onBuy?: (data: BuyInput) => void
  onCancel: () => void
  submitting: boolean
}) {
  const { data: accounts } = useAccounts()
  const { data: market } = useMarket(Boolean(onBuy))
  const { data: rates } = useRates()
  const [from, setFrom] = useState(defaultFrom)
  // "a:3" = conta 3; "m:5" = código 5 do Mercado; BTC_SHORTCUT = bitcoin ainda fora do Mercado.
  const [target, setTarget] = useState("")
  const [amount, setAmount] = useState("")
  // Troca e compra: dá para digitar qualquer um dos lados; o outro sai pela cotação.
  // Mexeu nos dois, valem os dois (spread, IOF).
  const [payText, setPayText] = useState("")
  const [unitsText, setUnitsText] = useState("")
  const [driver, setDriver] = useState<"pay" | "units" | "both">("units")
  const [date, setDate] = useState(todayISO())
  const [description, setDescription] = useState("")
  const [notes, setNotes] = useState("")

  const origin = accounts?.find((a) => a.id === from)
  const destination = target.startsWith("a:") ? accounts?.find((a) => a.id === Number(target.slice(2))) : undefined
  const fromCurrency = origin?.currency ?? "BRL"
  const symbol = target.startsWith("m:") ? market?.symbols.find((m) => m.id === Number(target.slice(2))) : undefined
  const buying = Boolean(symbol) || target === BTC_SHORTCUT
  const exchange = Boolean(destination && destination.currency !== fromCurrency)
  // Troca e compra: quantidade na unidade do destino, total na moeda de onde sai.
  const unit = exchange ? destination!.currency : symbol?.code ?? "BTC"
  const kind = exchange ? "currency" : (symbol?.kind ?? "crypto")
  const rateOf = (code: string) => (code === "BRL" ? 1 : rates?.[code as Currency]?.rate)
  const quote = exchange
    ? (rateOf(destination!.currency) ?? 0) / (rateOf(fromCurrency) ?? Infinity) || null
    : symbol
      ? symbol.quote && symbol.rate
        ? symbol.quote.price * symbol.rate
        : null
      : buying
        ? (rateOf("BTC") ?? null)
        : null
  const quotedAt = timeOf(
    exchange ? rates?.[destination!.currency as Currency]?.updated_at : symbol ? symbol.quote?.updated_at : rates?.BTC?.updated_at,
  )
  const places = kind === "crypto" ? 8 : 2
  const round = (value: number, digits: number) => Number(value.toFixed(digits))
  const pay = driver === "units" && quote ? round(Number(unitsText) * quote, 2) : Number(payText)
  const units = driver === "pay" && quote ? round(Number(payText) / quote, places) : Number(unitsText)
  const payShown = driver === "units" ? (pay > 0 ? pay.toFixed(2) : "") : payText
  const unitsShown = driver === "pay" ? (units > 0 ? String(units) : "") : unitsText
  const resetSides = () => {
    setPayText("")
    setUnitsText("")
    setDriver("units")
  }
  // "1 USD = R$ 5,74" e não "1 BRL = US$ 0,17": mostra pelo lado que vale mais de 1.
  const priceText = (perUnit: number) =>
    perUnit >= 1 || !exchange
      ? `1 ${unit} = ${formatQuote(perUnit, fromCurrency)}`
      : `1 ${fromCurrency} = ${formatQuote(1 / perUnit, unit)}`
  const converting = exchange || buying
  const hasForeign = accounts?.some((a) => a.currency !== "BRL")
  const label = (a: { name: string; currency: string }) => (a.currency === "BRL" ? a.name : `${a.name} (${a.currency})`)
  const ready = from > 0 && target !== "" && (converting ? units > 0 && pay > 0 : Number(amount) > 0)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (buying) {
          onBuy?.({
            symbol_id: symbol?.id,
            create: symbol ? undefined : { code: "BTC", kind: "crypto" },
            quantity: units,
            total: pay,
            market_price: quote ?? undefined,
            date,
            account_id: from,
            notes: notes || null,
          })
          return
        }
        onTransfer({
          from_account_id: from,
          to_account_id: Number(target.slice(2)),
          amount: converting ? pay : Number(amount),
          received: exchange ? units : undefined,
          date,
          description: description.trim() || undefined,
          notes: notes || null,
        })
      }}
      className="space-y-4"
    >
      <p className="-mt-2 text-xs text-slate-400">
        {buying
          ? "Sai da conta e vira o que você comprou, no Mercado. Não conta como gasto do mês."
          : exchange
            ? `Troca de moeda: sai ${fromCurrency} de uma conta e entra ${destination!.currency} na outra. Não é gasto nem receita.`
            : "Sai de uma conta e entra na outra no mesmo valor. Não conta como gasto nem como receita."}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="tr-from">Sai de</Label>
          <Select
            id="tr-from"
            value={from}
            onChange={(e) => {
              setFrom(Number(e.target.value))
              setTarget("")
              resetSides()
            }}
            required
          >
            <option value={0} disabled>
              Selecione
            </option>
            {accounts?.map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="tr-to">Vai para</Label>
          <Select
            id="tr-to"
            value={target}
            onChange={(e) => {
              setTarget(e.target.value)
              resetSides()
            }}
            required
          >
            <option value="" disabled>
              Selecione
            </option>
            <optgroup label="Contas">
              {accounts?.filter((a) => a.id !== from).map((a) => (
                <option key={a.id} value={`a:${a.id}`}>
                  {a.currency !== fromCurrency ? `Trocar por ${a.currency} · ${a.name}` : label(a)}
                </option>
              ))}
            </optgroup>
            {/* O Mercado conta em reais: compra só sai de conta em reais. */}
            {onBuy && fromCurrency === "BRL" && (
              <optgroup label="Comprar (fica no Mercado)">
                {market?.symbols.map((m) => (
                  <option key={m.id} value={`m:${m.id}`}>
                    Comprar {m.code} · {m.name}
                  </option>
                ))}
                {!market?.symbols.some((m) => m.kind === "crypto" && m.code === "BTC") && (
                  <option value={BTC_SHORTCUT}>₿ Comprar bitcoin (BTC)</option>
                )}
              </optgroup>
            )}
          </Select>
        </div>
      </div>
      <p className="-mt-2 text-[11px] text-slate-400">
        {hasForeign ? "Outra moeda? " : "Quer dólar (ou outra moeda) como dinheiro? "}
        Crie uma conta em{" "}
        <Link to="/contas" onClick={onCancel} className="text-indigo-600 hover:underline dark:text-indigo-400">
          Contas
        </Link>{" "}
        escolhendo a moeda, e troque por aqui. Ações e cripto: adicione no{" "}
        <Link to="/mercado" onClick={onCancel} className="text-indigo-600 hover:underline dark:text-indigo-400">
          Mercado
        </Link>
        .
      </p>

      {converting ? (
        <>
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm dark:bg-white/5">
            <p className="text-slate-500 dark:text-slate-400">
              Cotação agora:{" "}
              {quote ? <b className="font-semibold text-slate-800 dark:text-slate-100">{priceText(quote)}</b> : "sem cotação no momento — digite os dois lados"}
              {quote && quotedAt && <span className="text-xs text-slate-400"> · atualizada às {quotedAt}</span>}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="tr-pay">
                  Sai de {origin?.name ?? "conta"} ({fromCurrency})
                </Label>
                <Input
                  id="tr-pay"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={payShown}
                  onChange={(e) => {
                    setPayText(e.target.value)
                    setDriver((d) => (d === "units" && unitsText !== "" ? "both" : d === "both" ? "both" : "pay"))
                  }}
                  className="text-lg! font-semibold"
                />
              </div>
              <div>
                <Label htmlFor="tr-units">
                  {exchange ? `Entra em ${destination!.name}` : "Você recebe"} ({unit})
                </Label>
                <Input
                  id="tr-units"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={unitsShown}
                  onChange={(e) => {
                    setUnitsText(e.target.value)
                    setDriver((d) => (d === "pay" && payText !== "" ? "both" : d === "both" ? "both" : "units"))
                  }}
                  placeholder={kind === "crypto" ? "Ex.: 0,01" : "Ex.: 100"}
                  autoFocus
                  className="text-lg! font-semibold"
                />
              </div>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {driver === "both"
                ? "Você digitou os dois lados: vale o que você pagou de verdade."
                : "Digite qualquer um dos lados: o outro sai pela cotação. Pagou diferente (spread, IOF)? Ajuste o outro também."}
              {driver === "both" && quote && (
                <button
                  type="button"
                  onClick={() => setDriver(unitsText ? "units" : "pay")}
                  className="ml-1 text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Voltar à cotação
                </button>
              )}
            </p>
            {units > 0 && pay > 0 && (
              <p className="mt-2 border-t border-slate-200 pt-2 text-slate-600 dark:border-white/10 dark:text-slate-300">
                Sai <b>{formatMoney(pay, fromCurrency)}</b> e entra <b>{formatUnits(units, unit, kind)}</b> · {priceText(pay / units)}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="tr-date">Data</Label>
            <Input id="tr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          {exchange && (
            <div>
              <Label htmlFor="tr-description">Descrição (opcional)</Label>
              <Input
                id="tr-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex.: Dólar para a viagem"
              />
              <p className="mt-1 text-[11px] text-slate-400">A cotação e os valores vão junto, como histórico.</p>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="tr-amount">Valor{fromCurrency !== "BRL" ? ` (${fromCurrency})` : ""}</Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  {fromCurrency === "BRL" ? "R$" : fromCurrency}
                </span>
                <Input
                  id="tr-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={fromCurrency === "BRL" ? "pl-9 text-lg! font-semibold" : "pl-12 text-lg! font-semibold"}
                  required
                />
              </div>
            </div>
            <div>
              <Label htmlFor="tr-date">Data</Label>
              <Input id="tr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
          </div>
          <div>
            <Label htmlFor="tr-description">Descrição (opcional)</Label>
            <Input
              id="tr-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Saque no caixa eletrônico"
            />
          </div>
        </>
      )}

      <div>
        <Label htmlFor="tr-notes">Notas (opcional)</Label>
        <Input id="tr-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={submitting || !ready}>
          {buying
            ? pay > 0
              ? `Comprar por ${formatMoney(pay, fromCurrency)}`
              : "Comprar"
            : exchange
              ? pay > 0
                ? `Trocar ${formatMoney(pay, fromCurrency)}`
                : "Trocar"
              : "Transferir"}
        </Button>
      </div>
    </form>
  )
}
