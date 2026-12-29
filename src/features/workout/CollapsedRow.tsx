import { Check, ChevronDown, Dumbbell, Layers, Minus, SkipForward } from 'lucide-react'
import { ExerciseName } from '@/components/ui/ExerciseName'
import type { DragProps } from '@/components/ui/LongPressSortable'
import type { Settings } from '@/db/types'
import { setVolume } from '@/domain/load'
import { formatNumber, kgToDisplay } from '@/lib/format'
import { formatDelta, formatSessionVolume } from './formatStats'
import { PrBadge, Trend } from './Trend'
import { exerciseTrend, formatTrendAbs, isDone, isPartial, isSkipped, prSetIds, type Row } from './workoutRow'

/** Zugeklappte Übung: Name, Vergleich zum letzten Mal, bewegtes Gewicht und Satzzahl */
export function CollapsedRow({
  row: r,
  index,
  bodyweight,
  unit,
  drag,
  onOpen,
}: {
  row: Row
  index: number
  bodyweight: number | undefined
  unit: Settings['unit']
  drag: DragProps
  onOpen: () => void
}) {
  const done = isDone(r)
  const partial = isPartial(r)
  const skipped = isSkipped(r)
  const t = exerciseTrend(r, bodyweight)
  const hasPr = prSetIds(r, bodyweight).size > 0
  const doneSets = r.sets.filter((x) => x.setType === 'working' && x.completedAt)
  const badge = (
    <span
      className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${partial ? 'bg-warn/20 text-warn' : done ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-muted'}`}
    >
      {done ? <Check className="size-3.5" strokeWidth={3} /> : skipped ? <SkipForward className="size-3.5" /> : index + 1}
    </span>
  )
  const chevron = <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
  // Noch nichts erledigt: nur der Name
  if (doneSets.length === 0) {
    return (
      <button {...drag} onClick={onOpen} className="flex min-h-11 w-full items-center gap-2.5 rounded-xl bg-surface px-3 py-2 text-left active:bg-surface-2">
        {badge}
        <ExerciseName exercise={r.exercise} className={`text-sm font-semibold ${skipped ? 'text-muted' : ''}`} />
        {skipped && <span className="shrink-0 text-xs font-semibold text-warn">Übersprungen</span>}
        {chevron}
      </button>
    )
  }
  const vol = doneSets.reduce((a, x) => a + setVolume(r.kind, x.actualWeight, x.actualReps ?? 0, bodyweight), 0)
  const lastVol = formatSessionVolume(r.last, unit, r.kind, bodyweight)
  const better = t ? t.now > t.before : undefined
  const changed = !!t && Math.abs(t.now - t.before) >= 0.005
  const tone = !changed ? 'text-muted' : better ? 'text-success' : 'text-danger'
  return (
    <button {...drag} onClick={onOpen} className="w-full space-y-2.5 rounded-xl bg-surface px-3 py-2.5 text-left active:bg-surface-2">
      <span className="flex items-center gap-2.5">
        {badge}
        <ExerciseName exercise={r.exercise} />
        {hasPr && <PrBadge />}
        {chevron}
      </span>
      <span className="grid grid-cols-3 gap-2 text-xs">
        <span className={`flex items-center gap-1.5 font-bold ${tone}`}>
          {changed ? <Trend now={t!.now} before={t!.before} className="size-4" /> : <Minus className="size-4" />}
          {t ? (
            <span className="flex flex-col leading-tight">
              <span>{changed ? formatDelta(t.pct) : '±0 %'}</span>
              {changed && <span className="text-[10px] font-semibold opacity-80">{formatTrendAbs(t.now - t.before, r.kind, bodyweight != null, unit)}</span>}
            </span>
          ) : (
            <span>neu</span>
          )}
        </span>
        <span className="flex items-center justify-center gap-1.5 font-bold text-accent">
          <Dumbbell className="size-4" />
          <span className="flex flex-col leading-tight">
            <span>{r.kind === 'time' ? '–' : `${formatNumber(Math.round(kgToDisplay(vol, unit)))} ${unit}`}</span>
            {lastVol && <span className="text-[10px] font-semibold text-muted">zuletzt {lastVol}</span>}
          </span>
        </span>
        <span className={`flex items-center justify-end gap-1.5 font-bold ${partial ? 'text-warn' : 'text-muted'}`} title={partial ? 'Rest-Sätze übersprungen' : undefined}>
          <Layers className="size-4" />
          {doneSets.length}/{r.sets.filter((x) => x.setType === 'working').length} Sätze
        </span>
      </span>
    </button>
  )
}
