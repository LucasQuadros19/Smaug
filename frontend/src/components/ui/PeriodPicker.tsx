import { PRESETS, presetRange, type DateRange, type Preset } from "../../lib/chartRange"
import { todayISO } from "../../lib/format"
import { SegmentedControl } from "./SegmentedControl"

export type Period = { preset: Preset | "datas"; range: DateRange | null }

export const ALL_TIME: Period = { preset: "tudo", range: null }

/** Atalhos (1M, 3M... Tudo) ou duas datas escolhidas à mão. */
export function PeriodPicker({ value, onChange }: { value: Period; onChange: (next: Period) => void }) {
  const today = todayISO()
  const setDates = (from: string, to: string) => {
    if (from && to && from <= to) onChange({ preset: "datas", range: { from, to } })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl<Preset | "datas">
        ariaLabel="Período do gráfico"
        value={value.preset}
        onChange={(preset) =>
          onChange(
            preset === "datas"
              ? { preset, range: value.range ?? presetRange("3m", today) }
              : { preset, range: presetRange(preset, today) },
          )
        }
        options={[...PRESETS, { value: "datas", label: "Datas" }]}
      />
      {value.preset === "datas" && value.range && (
        <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <input
            type="date"
            aria-label="De"
            value={value.range.from}
            max={value.range.to}
            onChange={(e) => setDates(e.target.value, value.range!.to)}
            className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
          />
          até
          <input
            type="date"
            aria-label="Até"
            value={value.range.to}
            min={value.range.from}
            onChange={(e) => setDates(value.range!.from, e.target.value)}
            className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
          />
        </span>
      )}
    </div>
  )
}
