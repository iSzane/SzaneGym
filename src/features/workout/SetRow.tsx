import { Check, Flame } from 'lucide-react'
import type { Settings, WorkoutSet } from '@/db/types'
import { openSetValues } from '@/db/workouts'
import { warmupPercent, type LoadKind } from '@/domain/load'
import type { PerformedSet } from '@/domain/progression'
import { formatAmount, formatLoad } from '@/lib/format'
import { setTones } from './setCompare'
import { PrBadge } from './Trend'

/** Spalten der Satztabelle (Kopfzeile und Zeilen müssen gleich sein) */
export const SET_GRID = 'grid grid-cols-[20px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-1'

/** Ein Satz als Tabellenzeile: Nummer · letztes Mal · Ziel · Ergebnis · Häkchen */
export function SetRow({
  set: s,
  label,
  kind,
  unit,
  prev,
  workingTarget,
  baseWeight,
  isActive,
  skipped,
  isPr,
  onSelect,
  onToggle,
}: {
  set: WorkoutSet
  /** Nummer des Arbeitssatzes bzw. „W“ */
  label: string
  kind: LoadKind
  unit: Settings['unit']
  /** Der gleiche Arbeitssatz beim letzten Training */
  prev: PerformedSet | undefined
  /** Zielgewicht des ersten Arbeitssatzes – Bezug für die Prozent der Aufwärmsätze */
  workingTarget: number | undefined
  baseWeight: number | undefined
  isActive: boolean
  /** Rest der angefangenen Übung übersprungen */
  skipped: boolean
  isPr: boolean
  onSelect: () => void
  onToggle: () => void
}) {
  const warm = s.setType === 'warmup'
  const done = !!s.completedAt
  const text = (weight: number | undefined, reps: number | undefined) => (kind === 'time' ? formatAmount(kind, reps) : `${formatLoad(kind, weight, unit)} × ${reps ?? '–'}`)
  // Aufwärmsatz: Anteil am Arbeitsgewicht statt „letztes Mal“
  const pct = warm ? warmupPercent(s.targetWeight, workingTarget, kind, baseWeight) : undefined
  const tones = setTones(kind, { weight: s.actualWeight, reps: s.actualReps }, warm ? undefined : prev, warm ? undefined : s.targetReps)
  const draft = done ? undefined : openSetValues(s)

  let result = <span className="text-muted">–</span>
  if (done) {
    result = (
      // RIR und Rekord stehen darunter, damit Gewicht und Wdh. nie abgeschnitten werden
      <span className="min-w-0">
        <span className="block truncate text-[13px]">
          {kind !== 'time' && <span className={tones.weight}>{formatLoad(kind, s.actualWeight, unit)}</span>}
          {kind !== 'time' && ' × '}
          <span className={tones.reps}>{formatAmount(kind, s.actualReps)}</span>
        </span>
        {(isPr || s.rir != null) && (
          <span className="mt-0.5 flex items-center gap-1.5">
            {isPr && <PrBadge />}
            {s.rir != null && <span className="text-[10px] font-semibold text-muted">RIR {s.rir}</span>}
          </span>
        )}
      </span>
    )
  } else if (skipped) {
    result = <span className="text-[12px] font-semibold text-warn">übersprungen</span>
  } else if (!isActive && draft?.entered) {
    // Eingetragen, aber noch nicht abgehakt: blass anzeigen, damit man sieht, dass es gemerkt ist
    result = (
      <span className="truncate text-muted" aria-label="Eingetragen, noch nicht abgehakt">
        {text(draft.weight, draft.reps)}
      </span>
    )
  }

  return (
    <div className="flex items-center gap-1 px-1 py-0.5">
      <button onClick={onSelect} disabled={done || skipped} className={`${SET_GRID} min-h-11 min-w-0 flex-1 rounded-xl text-left`} aria-label={`Satz ${label}`}>
        <span className={`text-[13px] font-bold ${warm ? 'text-accent' : ''}`}>{warm ? <Flame className="size-4" aria-label="Aufwärmsatz" /> : label}</span>
        <span className="truncate text-[12px] text-text/80">
          {!warm
            ? prev
              ? text(prev.weight, prev.reps)
              : '–'
            : pct != null && (
                <span className="text-muted" aria-label={`${pct} % des Arbeitsgewichts`}>
                  {pct} %
                </span>
              )}
        </span>
        <span className="truncate text-[12px] font-semibold text-suggest">{text(s.targetWeight, s.targetReps)}</span>
        <span className="flex min-w-0 items-center gap-1 text-[14px] font-bold">{result}</span>
      </button>
      <button
        onClick={onToggle}
        className={`tap-44 flex size-9 shrink-0 items-center justify-center rounded-[11px] ${skipped ? 'bg-warn text-bg' : done ? (warm ? 'bg-surface-2 text-muted' : 'bg-accent text-bg') : 'border border-border text-transparent active:bg-border'}`}
        aria-label={skipped ? `Satz ${label} übersprungen – wieder öffnen` : done ? `Satz ${label} wieder öffnen` : `Satz ${label} erledigt`}
        aria-pressed={done || skipped}
      >
        <Check className="size-[18px]" strokeWidth={3} />
      </button>
    </div>
  )
}
