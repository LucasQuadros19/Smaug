import type { ReactNode } from "react"
import { X, ZoomIn } from "lucide-react"

/** A faixa com o resumo do trecho selecionado no gráfico, com Ampliar e X. */
export function SelectionBar({ children, onZoom, onClear }: { children: ReactNode; onZoom?: () => void; onClear: () => void }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-900 dark:bg-indigo-500/10 dark:text-indigo-200">
      <span className="min-w-0 flex-1">{children}</span>
      {onZoom && (
        <button type="button" onClick={onZoom} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium hover:bg-indigo-100 dark:hover:bg-indigo-500/20">
          <ZoomIn size={13} /> Ampliar
        </button>
      )}
      <button type="button" onClick={onClear} aria-label="Tirar a seleção" className="rounded-md p-0.5 hover:bg-indigo-100 dark:hover:bg-indigo-500/20">
        <X size={14} />
      </button>
    </div>
  )
}

/** Valor com sinal e cor: verde subiu, vermelho caiu. */
export function Signed({ value, format, percent }: { value: number; format: (v: number) => string; percent?: number | null }) {
  const up = value >= 0
  return (
    <span className={up ? "font-semibold text-emerald-600 dark:text-emerald-400" : "font-semibold text-rose-600 dark:text-rose-400"}>
      {up ? "+" : "−"}
      {format(Math.abs(value))}
      {percent != null && ` (${up ? "+" : "−"}${Math.abs(percent).toFixed(1).replace(".", ",")}%)`}
    </span>
  )
}
