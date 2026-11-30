import { useSyncExternalStore } from "react"

/** Avisos curtos no canto da tela: "Transação excluída", ou o erro de uma ação que não tem janela própria. */
export type ToastAction = { label: string; run: () => void }
export type Toast = { id: number; message: string; tone: "success" | "error"; action?: ToastAction }

let toasts: Toast[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())

export function toast(message: string, tone: Toast["tone"] = "success", action?: ToastAction) {
  const item = { id: nextId++, message, tone, action }
  toasts = [...toasts, item]
  emit()
  // Erro e aviso com "Desfazer" ficam mais tempo: dá para ler e reagir.
  setTimeout(() => dismiss(item.id), action ? 15000 : tone === "error" ? 7000 : 3500)
}

export function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id)
  emit()
}

/** Para `onError` de ações sem janela: mostra o motivo que o servidor deu. */
export const toastError = (error: Error) => toast(error.message, "error")

export function useToasts() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => toasts
  )
}
