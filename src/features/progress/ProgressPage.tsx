import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, TrendingUp, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { useSettings } from '@/db/settings'
import {
  VOLUME_MAX,
  VOLUME_MIN,
  exerciseOverviews,
  exerciseSeries,
  startOfWeek,
  volumeStatus,
  weeklyVolume,
  workoutSummaries,
  type SeriesPoint,
  type WorkoutSummary,
} from '@/db/stats'
import { formatNumber, formatScore, formatSet, kgToDisplay, METRIC_LABELS } from '@/lib/format'
import type { ScoreMetric } from '@/domain/load'
import { MUSCLE_LABELS } from '@/lib/labels'
import { formatDelta, formatDuration } from '@/features/workout/formatStats'
import { RecentSessions } from '@/features/workout/RecentSessions'
import { MonthView } from './MonthView'
import { StatsView } from './StatsView'
import { MuscleMap } from './MuscleMap'
import { BodyView } from '@/features/body/BodyView'

const DOW = ['SO', 'MO', 'DI', 'MI', 'DO', 'FR', 'SA']

type Tab = 'history' | 'exercises' | 'stats' | 'body'
const TABS: [Tab, string][] = [
  ['history', 'Verlauf'],
  ['exercises', 'Übungen'],
  ['stats', 'Statistik'],
  ['body', 'Körper'],
]

export function ProgressPage() {
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  const [selected, setSelected] = useState<string | null>(null)
  // Zustand in der URL, damit „Zurück“ aus einer Einheit genau hierher führt:
  // ?tab=… · ?day=<planDayId> (Filter nach Trainingstag) · ?view=month (Kalender statt Liste)
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const tab = (TABS.some(([t]) => t === params.get('tab')) ? params.get('tab') : 'history') as Tab
  const dayFilter = params.get('day')
  const monthView = params.get('view') === 'month'
  const updateParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const setTab = (t: Tab) => updateParams({ tab: t === 'history' ? null : t })
  const back = `${location.pathname}${location.search}`

  const summaries = useLiveQuery(() => workoutSummaries(), [])
  const overviews = useLiveQuery(() => exerciseOverviews(), [])
  const exerciseId = selected ?? overviews?.[0]?.exerciseId ?? null
  const series = useLiveQuery(async () => (exerciseId ? (await exerciseSeries(exerciseId)).points : []), [exerciseId])
  const current = overviews?.find((o) => o.exerciseId === exerciseId)

  const noWorkouts = summaries?.length === 0 && tab !== 'body'
  const dayOptions = trainingDayOptions(summaries ?? [])
  const activeDay = dayOptions.some((o) => o.key === dayFilter) ? dayFilter : null
  const visible = activeDay ? (summaries ?? []).filter((s) => dayKey(s) === activeDay) : (summaries ?? [])
  const months = groupByMonth(visible)

  return (
    <>
      <PageHeader title="Fortschritt" />
      <div className="space-y-3 px-4 pb-6 tabular-nums">
        <div className="grid grid-cols-4 rounded-xl bg-surface p-[3px]" role="tablist">
          {TABS.map(([v, label]) => (
            <button
              key={v}
              role="tab"
              aria-selected={tab === v}
              onClick={() => setTab(v)}
              className={`rounded-[9px] py-2 text-[13px] ${tab === v ? 'bg-border font-bold' : 'font-semibold text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'exercises' || (tab === 'history' && !monthView)) && current && series && series.length > 0 && (
          <section className="space-y-2 rounded-[20px] bg-surface px-3.5 pt-3.5 pb-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs text-muted">
                  {current.name} · {METRIC_LABELS[current.metric]}
                </div>
                <div className="text-2xl font-extrabold">
                  {formatScore(current.metric, series[series.length - 1]!.e1rm, unit)}{' '}
                  {current.change != null && (
                    <span className={`text-[13px] font-bold ${current.change >= 0 ? 'text-success' : 'text-warn'}`}>{formatDelta(current.change)}</span>
                  )}
                </div>
              </div>
              <span className="shrink-0 text-[11px] text-muted">{series.length} Trainings</span>
            </div>
            <Chart points={series} unit={unit} metric={current.metric} />
            <p className="text-[11px] text-muted">
              Bester Satz: {formatSet(current.kind, current.best.weight, current.best.reps, unit)}
            </p>
            {tab === 'exercises' && exerciseId && (
              <div className="border-t border-surface-2 pt-2">
                <div className="text-[10px] font-bold tracking-wider text-muted">LETZTE TRAININGS IM VERGLEICH</div>
                <RecentSessions exerciseId={exerciseId} unit={unit} />
              </div>
            )}
          </section>
        )}

        {noWorkouts && (
          <section className="rounded-[20px] bg-surface">
            <EmptyState icon={TrendingUp} title="Noch keine Trainings" text="Nach deinem ersten Training siehst du hier Verlauf, Rekorde, Statistik und Kurven pro Übung." />
          </section>
        )}

        {tab === 'body' && <BodyView />}

        {tab === 'history' && !noWorkouts && dayOptions.length > 1 && (
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" role="group" aria-label="Nach Trainingstag filtern">
            {[{ key: null, label: `Alle · ${summaries?.length ?? 0}` }, ...dayOptions.map((o) => ({ key: o.key, label: `${o.label} · ${o.count}` }))].map((o) => (
              <button
                key={o.key ?? 'all'}
                aria-pressed={activeDay === o.key}
                onClick={() => updateParams({ day: o.key })}
                className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-bold whitespace-nowrap ${activeDay === o.key ? 'bg-text text-bg' : 'bg-surface text-muted'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}

        {tab === 'history' && !noWorkouts && (
          <div className="flex justify-end gap-1">
            {(
              [
                [false, 'Liste'],
                [true, 'Monat'],
              ] as const
            ).map(([month, label]) => (
              <button
                key={label}
                aria-pressed={monthView === month}
                onClick={() => updateParams({ view: month ? 'month' : null })}
                className={`h-7 rounded-lg px-2.5 text-[12px] font-bold ${monthView === month ? 'bg-border text-text' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {tab === 'history' && monthView && <MonthView summaries={visible} back={back} />}

        {tab === 'history' &&
          !monthView &&
          months.map((m) => (
            <div key={m.key} className="space-y-1.5">
              <div className="flex justify-between px-1">
                <span className="text-xs font-bold text-muted">{m.label}</span>
                <span className="text-xs text-muted">
                  {m.items.length} {m.items.length === 1 ? 'Einheit' : 'Einheiten'}
                </span>
              </div>
              {m.items.map((s) => {
                const d = new Date(s.workout.startedAt)
                const tone = s.delta == null ? 'flat' : s.delta > 0.0005 ? 'up' : s.delta < -0.0005 ? 'down' : 'flat'
                return (
                  <Link key={s.workout.id} to={`/history/${s.workout.id}`} state={{ back }} className="flex items-center gap-3 rounded-[14px] bg-surface px-3 py-2.5 active:bg-surface-2">
                    <span className="flex w-[38px] flex-col items-center">
                      <span className="text-[10px] font-bold text-muted">{DOW[d.getDay()]}</span>
                      <span className="text-[17px] font-extrabold">{d.getDate()}</span>
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">{s.workout.name}</span>
                      <span className="truncate text-[11px] text-muted">
                        {formatDuration(s.durationMs)} · {formatNumber(Math.round(kgToDisplay(s.volume, unit)))} {unit}
                        {s.records > 0 && (
                          <>
                            {' · '}
                            <Trophy className="inline size-3 -translate-y-px text-accent" /> {s.records}
                          </>
                        )}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${tone === 'up' ? 'bg-accent/15 text-success' : tone === 'down' ? 'bg-warn/15 text-warn' : 'bg-surface-2 text-muted'}`}
                    >
                      {s.delta == null ? 'neu' : formatDelta(s.delta)}
                    </span>
                  </Link>
                )
              })}
            </div>
          ))}

        {tab === 'stats' && !noWorkouts && summaries && (
          <>
            <MuscleMap />
            <StatsView summaries={summaries} unit={unit} />
            <VolumeView />
          </>
        )}

        {tab === 'exercises' && (
          <div className="space-y-1.5">
            {overviews?.map((o) => (
              <button
                key={o.exerciseId}
                onClick={() => setSelected(o.exerciseId)}
                className={`flex w-full items-center gap-3 rounded-[14px] bg-surface px-3 py-2.5 text-left active:bg-surface-2 ${o.exerciseId === exerciseId ? 'shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : ''}`}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{o.name}</span>
                  <span className="text-[11px] text-muted">
                    {o.sessions} Trainings · {o.metric === 'e1rm' ? `bestes 1RM ${formatScore(o.metric, o.best.e1rm, unit)}` : `${METRIC_LABELS[o.metric]} ${formatScore(o.metric, o.best.e1rm, unit)}`}
                  </span>
                </span>
                {o.change != null && (
                  <span className={`shrink-0 text-xs font-bold ${o.change >= 0 ? 'text-success' : 'text-warn'}`}>{formatDelta(o.change)}</span>
                )}
                <ChevronRight className="size-4 shrink-0 text-muted" />
              </button>
            ))}
          </div>
        )}
      </div>
    </>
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
  const first = points[0]!
  const lastP = points[points.length - 1]!
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-[90px] w-full"
      role="img"
      aria-label={`${METRIC_LABELS[metric]} von ${formatScore(metric, first.e1rm, unit)} auf ${formatScore(metric, lastP.e1rm, unit)}`}
    >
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

const dayKey = (s: WorkoutSummary) => s.workout.planDayId ?? `name:${s.workout.name}`

/** Trainingstage, die im Verlauf vorkommen – Name der jüngsten Einheit, häufigste zuerst */
function trainingDayOptions(summaries: WorkoutSummary[]) {
  const byKey = new Map<string, { key: string; label: string; count: number }>()
  for (const s of summaries) {
    const k = dayKey(s)
    const o = byKey.get(k)
    if (o) o.count++
    else byKey.set(k, { key: k, label: s.workout.name, count: 1 })
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'de'))
}

function groupByMonth(summaries: WorkoutSummary[]) {
  const groups: { key: string; label: string; items: WorkoutSummary[] }[] = []
  for (const s of summaries) {
    const d = new Date(s.workout.startedAt)
    const key = `${d.getFullYear()}-${d.getMonth()}`
    let g = groups[groups.length - 1]
    if (!g || g.key !== key) {
      const sameYear = d.getFullYear() === new Date().getFullYear()
      g = { key, label: d.toLocaleDateString('de-DE', sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' }).toUpperCase(), items: [] }
      groups.push(g)
    }
    g.items.push(s)
  }
  return groups
}

const BAR_MAX = 24 // Skalenende des Balkens (Sätze)

function VolumeView() {
  const [offset, setOffset] = useState(0) // Wochen zurück
  // Kalenderwochen per setDate – feste 7 × 24 h verrutschen bei der Zeitumstellung
  const ref = new Date()
  ref.setDate(ref.getDate() - offset * 7)
  const weekStart = startOfWeek(ref)
  const data = useLiveQuery(() => weeklyVolume(weekStart), [weekStart])
  const current = offset === 0

  const end = new Date(weekStart)
  end.setDate(end.getDate() + 6)
  const range = `${new Date(weekStart).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`
  const title = current ? 'Diese Woche' : offset === 1 ? 'Letzte Woche' : range
  const trained = data?.filter((v) => v.sets > 0) ?? []
  const untrained = data?.filter((v) => v.sets === 0) ?? []

  const color = (sets: number) => {
    const st = volumeStatus(sets)
    return st === 'ok' ? 'bg-accent' : st === 'high' ? 'bg-red-400' : current ? 'bg-suggest' : 'bg-warn'
  }
  const textColor = (sets: number) => {
    const st = volumeStatus(sets)
    return st === 'ok' ? 'text-success' : st === 'high' ? 'text-red-400' : current ? 'text-suggest' : 'text-warn'
  }

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-3.5">
      <div className="flex items-center justify-between">
        <button onClick={() => setOffset(offset + 1)} className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted" aria-label="Vorherige Woche">
          <ChevronLeft className="size-5" />
        </button>
        <div className="text-center">
          <div className="font-bold">{title}</div>
          {(current || offset === 1) && <div className="text-[11px] text-muted">{range}</div>}
        </div>
        <button
          onClick={() => setOffset(Math.max(0, offset - 1))}
          disabled={current}
          className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted disabled:opacity-30"
          aria-label="Nächste Woche"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {data && trained.length === 0 && <p className="py-4 text-center text-sm text-muted">In dieser Woche noch kein Training.</p>}

      <ul className="space-y-2.5">
        {trained.map((v) => (
          <li key={v.muscle}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-semibold">{MUSCLE_LABELS[v.muscle]}</span>
              <span className={`font-extrabold tabular-nums ${textColor(v.sets)}`}>{formatNumber(v.sets)}</span>
            </div>
            <div className="relative h-2 rounded-full bg-surface-2">
              <span
                className="absolute inset-y-0 bg-white/8"
                style={{ left: `${(VOLUME_MIN / BAR_MAX) * 100}%`, width: `${((VOLUME_MAX - VOLUME_MIN) / BAR_MAX) * 100}%` }}
              />
              <span className={`absolute inset-y-0 left-0 rounded-full ${color(v.sets)}`} style={{ width: `${Math.min(100, (v.sets / BAR_MAX) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>

      {untrained.length > 0 && trained.length > 0 && (
        <p className="text-xs text-muted">Nicht trainiert: {untrained.map((v) => MUSCLE_LABELS[v.muscle]).join(', ')}</p>
      )}

      <p className="border-t border-surface-2 pt-2.5 text-[11px] leading-relaxed text-muted">
        Ziel: {VOLUME_MIN}–{VOLUME_MAX} harte Sätze pro Muskel und Woche (grün). Darunter {current ? 'ist die Woche noch nicht vorbei' : 'zu wenig für optimalen Muskelaufbau'}, darüber wird die Erholung knapp. Der
        Hauptmuskel zählt jeden Arbeitssatz voll, weitere beteiligte Muskeln halb.
      </p>
    </section>
  )
}
