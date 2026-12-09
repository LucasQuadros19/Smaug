import { useRef, useState } from "react"
import type { MouseHandlerDataParam } from "recharts"
import { ordered } from "../lib/chartRange"

const indexOf = (state: MouseHandlerDataParam | undefined) => {
  const index = Number(state?.activeTooltipIndex ?? NaN)
  return Number.isInteger(index) ? index : null
}

/**
 * Arrastar o mouse no gráfico de um ponto a outro, como nos gráficos de ações.
 * `selection` são os índices das duas pontas, em ordem (já durante o arraste).
 * Clicar sem arrastar tira a seleção.
 */
export function useDragRange() {
  const [anchor, setAnchor] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [picked, setPicked] = useState<[number, number] | null>(null)
  // O clique que fecha um arraste não é um clique na barra.
  const dragged = useRef(false)

  const live = anchor !== null && hover !== null && hover !== anchor ? ordered(anchor, hover) : null
  const finish = () => {
    if (live) {
      setPicked(live)
      dragged.current = true
    }
    setAnchor(null)
    setHover(null)
  }

  return {
    selection: live ?? picked,
    dragging: live !== null,
    clear: () => setPicked(null),
    /** true logo depois de um arraste: o onClick do gráfico deve ignorar esse clique. */
    consumeDrag: () => {
      const was = dragged.current
      dragged.current = false
      return was
    },
    handlers: {
      onMouseDown: (state: MouseHandlerDataParam) => {
        const index = indexOf(state)
        setPicked(null)
        if (index !== null) {
          setAnchor(index)
          setHover(index)
        }
      },
      onMouseMove: (state: MouseHandlerDataParam) => {
        const index = indexOf(state)
        if (anchor !== null && index !== null) setHover(index)
      },
      onMouseUp: finish,
      onMouseLeave: finish,
    },
  }
}
