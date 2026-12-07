import { useLiveQuery } from 'dexie-react-hooks'
import { Dumbbell, Trophy } from 'lucide-react'
import { useState } from 'react'
import { db } from '@/db/db'
import { getSettings } from '@/db/settings'
import type { WorkoutSummary } from '@/db/stats'
import { exerciseOverviews, exerciseSeries, type SeriesPoint } from '@/db/stats'
import { formatScore, formatSet, METRIC_LABELS } from '@/lib/format'
import type { ScoreMetric } from '@/domain/load'
import { formatDelta } from '@/features/workout/formatStats'
import { RecentSessions } from '@/features/workout/RecentSessions'

const RANGES: [days: number | null, label: string][] = [
  [90, '3 M'],
  [180, '6 M'],
  [365, '1 J'],
  [null, 'Alle'],
]

/** Verlauf einer einzelnen Übung: Auswahl, Zeitraum, Kurve, Bestwerte und letzte Trainings */
export function ExerciseView({
  unit,
  summaries,
  dayKey,
  onDayChange,
}: {
  unit: 'kg' | 'lbs'
  summaries: WorkoutSummary[]
  dayKey: string | null
  onDayChange: (key: string | null) => void
}) {
  // Zuletzt trainierte Übung zuerst
  const overviews = useLiveQuery(async () => (await exerciseOverviews()).sort((a, b) => b.lastAt - a.lastAt), [])
  const [selected, setSelected] = useState<string | null>(null)
  const [range, setRange] = useState<number | null>(180)
  // Trainingstage des aktiven Plans (A Tag, B Tag, UK …), nur mit vorhandenen Trainings
  const keyOf = (s: WorkoutSummary) => s.workout.planDayId ?? `name:${s.workout.name}`
  const planDays = useLiveQuery(async () => {
    const { activePlanId } = await getSettings()
    return activePlanId ? (await db.planDays.where('planId').equals(activePlanId).toArray()).sort((x, y) => x.orderIndex - y.orderIndex) : []
  }, [])
  const trained = new Set(summaries.map((s) => s.workout.planDayId).filter(Boolean))
  const dayList = (planDays ?? []).filter((d) => trained.has(d.id)).map((d) => ({ key: d.id, name: d.name }))
  const days = new Map(dayList.map((d) => [d.key, d]))
  const dayLabel = (d: { name: string }) => d.name
  const activeDay = dayKey && days.has(dayKey) ? dayKey : null
  // Übungen, die an diesem Trainingstag vorkamen (null = alle)
  const inDay = useLiveQuery(async () => {
    if (!activeDay) return null
    const ids = new Set(summaries.filter((s) => keyOf(s) === activeDay).map((s) => s.workout.id))
    return new Set((await db.workoutExercises.toArray()).filter((we) => ids.has(we.workoutId)).map((we) => we.exerciseId))
  }, [activeDay, summaries.length])
  const options = (overviews ?? []).filter((o) => !activeDay || inDay?.has(o.exerciseId))
  const exerciseId = options.find((o) => o.exerciseId === selected)?.exerciseId ?? options[0]?.exerciseId ?? null
  const current = options.find((o) => o.exerciseId === exerciseId)
  const all = useLiveQuery(async () => (exerciseId ? (await exerciseSeries(exerciseId)).points : []), [exerciseId])
  const points = (all ?? []).filter((p) => range == null || p.at >= Date.now() - range * 86_400_000)

  if (!overviews) return null
  if (overviews.length === 0) return <p className="rounded-[20px] bg-surface p-6 text-center text-sm text-muted">Noch keine Übung trainiert.</p>

  const first = points[0]
  const last = points[points.length - 1]
  const change = first && last && first.e1rm > 0 && points.length > 1 ? last.e1rm / first.e1rm - 1 : null

  return (
    <div className="space-y-3 tabular-nums">
      <select
        value={activeDay ?? ''}
        onChange={(e) => onDayChange(e.target.value || null)}
        aria-label="Trainingstag wählen"
        className="h-11 w-full rounded-xl bg-surface px-3 text-[15px] font-semibold outline-none"
      >
        <option value="">Alle Trainingstage</option>
        {dayList.map((d) => (
          <option key={d.key} value={d.key}>
            {dayLabel(d)}
          </option>
        ))}
      </select>

      <select
        value={exerciseId ?? ''}
        onChange={(e) => setSelected(e.target.value)}
        aria-label="Übung wählen"
        className="h-11 w-full rounded-xl bg-surface px-3 text-[15px] font-semibold outline-none"
      >
        {options.map((o) => (
          <option key={o.exerciseId} value={o.exerciseId}>
            {o.name}
          </option>
        ))}
      </select>

      <div className="flex gap-1.5" role="group" aria-label="Zeitraum">
        {RANGES.map(([d, label]) => (
          <button
            key={label}
            aria-pressed={range === d}
            onClick={() => setRange(d)}
            className={`h-8 rounded-full px-3 text-[12px] font-bold whitespace-nowrap ${range === d ? 'bg-text text-bg' : 'bg-surface text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {current && (
        <section className="space-y-2 rounded-[20px] bg-surface px-3.5 pt-3.5 pb-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs text-muted">{METRIC_LABELS[current.metric]}</div>
              <div className="text-2xl font-extrabold">{last ? formatScore(current.metric, last.e1rm, unit) : '–'}</div>
            </div>
            {change != null && <span className={`text-[13px] font-bold ${change >= 0 ? 'text-success' : 'text-danger'}`}>{formatDelta(change)}</span>}
          </div>
          {points.length > 0 ? (
            <Chart points={points} unit={unit} metric={current.metric} />
          ) : (
            <p className="py-6 text-center text-sm text-muted">In diesem Zeitraum kein Training.</p>
          )}
          {points.length > 0 && <p className="text-right text-[11px] text-muted">{points.length} {points.length === 1 ? 'Training' : 'Trainings'}</p>}
        </section>
      )}

      {current && (
        <div className="grid grid-cols-2 gap-2">
          <Tile icon={<Trophy />} value={formatScore(current.metric, current.best.e1rm, unit)} label={`Bestes · ${METRIC_LABELS[current.metric]}`} />
          <Tile icon={<Dumbbell />} value={formatSet(current.kind, current.best.weight, current.best.reps, unit)} label="Bester Satz" />
        </div>
      )}

      {exerciseId && (
        <section className="rounded-[20px] bg-surface px-3.5 pt-3 pb-2">
          <div className="text-[10px] font-bold tracking-wider text-muted">LETZTE TRAININGS IM VERGLEICH</div>
          <RecentSessions exerciseId={exerciseId} unit={unit} />
        </section>
      )}
    </div>
  )
}

function Tile({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-[14px] bg-surface p-3">
      <div className="flex items-center gap-2 text-[17px] leading-tight font-extrabold">
        <span className="flex shrink-0 text-accent [&>svg]:size-[18px]">{icon}</span>
        <span className="truncate">{value}</span>
      </div>
      <div className="mt-0.5 text-[11px] leading-tight text-muted">{label}</div>
    </div>
  )
}

function Chart({ points, unit, metric }: { points: SeriesPoint[]; unit: 'kg' | 'lbs'; metric: ScoreMetric }) {
  const W = 330
  const H = 90
  const vals = points.map((p) => p.e1rm)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const xy = points.map((p, i) => [points.length === 1 ? W / 2 : (i / (points.length - 1)) * (W - 8) + 4, H - 8 - ((p.e1rm - min) / span) * (H - 24)] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = xy[xy.length - 1]!
  const firstP = points[0]!
  const lastP = points[points.length - 1]!
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[90px] w-full" role="img" aria-label={`${METRIC_LABELS[metric]} von ${formatScore(metric, firstP.e1rm, unit)} auf ${formatScore(metric, lastP.e1rm, unit)}`}>
      <defs>
        <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4ade80" stopOpacity="0.28" />
          <stop offset="1" stopColor="#4ade80" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M0 22H${W}M0 52H${W}M0 82H${W}`} stroke="#1d2128" strokeWidth="1" />
      {xy.length > 1 && <path d={`${line} L${last[0]} ${H} L${xy[0]![0]} ${H}Z`} fill="url(#chartFill)" />}
      <path d={line} fill="none" stroke="#4ade80" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="4" fill="#4ade80" />
    </svg>
  )
}
