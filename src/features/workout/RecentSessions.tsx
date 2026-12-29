import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { exerciseHistory, type ExerciseSession } from '@/db/workouts'
import { relativeDay } from '@/db/stats'
import { bodyweightAt, loadKind, compareSets, scoreMetric, type LoadKind, type ScoreMetric } from '@/domain/load'
import type { BodyEntry } from '@/db/types'
import { formatDelta, formatLastSets, formatSessionVolume } from './formatStats'

/**
 * Veränderung einer Einheit zur vorherigen, Satz für Satz verglichen (bei Körpergewicht inkl. Körpergewicht).
 * Ohne bewegte Last (z. B. 0 kg eingetragen) zählen die Wdh.
 */
export function sessionDelta(s: ExerciseSession, prev: ExerciseSession, kind: LoadKind = 'weight', metric: ScoreMetric = 'e1rm', body: BodyEntry[] = []): number | null {
  const bw = (x: ExerciseSession) => (kind === 'bodyweight' ? bodyweightAt(body, x.workout.startedAt) : undefined)
  const res = compareSets(metric, kind, s.sets, prev.sets, bw(s), bw(prev)) ?? compareSets('reps', kind, s.sets, prev.sets)
  return res?.pct ?? null
}

/** Was bei dieser Übung zuletzt an genau diesem Trainingstag gemacht wurde (z. B. „OK A“) */
export function LastOnDay({ exerciseId, workoutId, unit }: { exerciseId: string; workoutId: string; unit: 'kg' | 'lbs' }) {
  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout?.planDayId) return null
    const kind = loadKind(await db.exercises.get(exerciseId))
    const [last] = await exerciseHistory(exerciseId, db, { before: workout.startedAt, limit: 1, planDayId: workout.planDayId })
    const bodyweight = last && kind === 'bodyweight' ? bodyweightAt(await db.bodyEntries.toArray(), last.workout.startedAt) : undefined
    return { name: workout.name, kind, last, volume: last ? formatSessionVolume(last.sets, unit, kind, bodyweight) : '' }
  }, [exerciseId, workoutId, unit])
  if (!data) return null
  const { name, kind, last, volume } = data
  return (
    <div className="mb-1 border-b border-border/60 pb-1.5" role="group" aria-label={`Zuletzt an ${name}`}>
      <div className="pt-1 text-[10px] font-bold tracking-wider text-muted">
        ZULETZT AN „{name}“{last ? ` · ${relativeDay(last.workout.startedAt)}` : ''}
      </div>
      <div className="mt-0.5 flex items-baseline gap-2.5 tabular-nums">
        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{last ? formatLastSets(last.sets, unit, kind) : <span className="font-normal text-muted">Hier noch nicht gemacht.</span>}</span>
        {volume && <span className="shrink-0 text-[11px] text-muted">{volume}</span>}
      </div>
    </div>
  )
}

/**
 * Die letzten Trainings einer Übung im Vergleich: Datum, Sätze, Gesamtsumme und Veränderung zur jeweils vorherigen Einheit.
 * Laufende Trainings sind nicht enthalten (exerciseHistory nimmt nur abgeschlossene).
 */
export function RecentSessions({ exerciseId, unit, limit = 5, className = '' }: { exerciseId: string; unit: 'kg' | 'lbs'; limit?: number; className?: string }) {
  // Eine Einheit mehr laden, damit auch die älteste angezeigte einen Vergleich hat
  const data = useLiveQuery(async () => {
    const kind = loadKind(await db.exercises.get(exerciseId))
    const body = kind === 'bodyweight' ? await db.bodyEntries.toArray() : []
    const metric = scoreMetric(kind, body.some((b) => b.weight != null))
    return { kind, metric, body, sessions: await exerciseHistory(exerciseId, db, { limit: limit + 1 }) }
  }, [exerciseId, limit])
  if (!data) return null
  const { kind, metric, body, sessions } = data
  if (sessions.length === 0) return <p className={`text-xs text-muted ${className}`}>Noch keine früheren Trainings mit dieser Übung.</p>

  return (
    <ul className={`divide-y divide-border/60 tabular-nums ${className}`} aria-label="Letzte Trainings dieser Übung">
      {sessions.slice(0, limit).map((s, i) => {
        const prev = sessions[i + 1]
        const delta = prev ? sessionDelta(s, prev, kind, metric, body) : null
        const volume = formatSessionVolume(s.sets, unit, kind, kind === 'bodyweight' ? bodyweightAt(body, s.workout.startedAt) : undefined)
        const d = new Date(s.workout.startedAt)
        return (
          <li key={s.workout.id} className="flex items-center gap-2.5 py-1.5">
            <span className="flex w-[52px] shrink-0 flex-col leading-tight">
              <span className="text-[12px] font-bold">{d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</span>
              <span className="text-[10px] text-muted">{relativeDay(s.workout.startedAt)}</span>
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{formatLastSets(s.sets, unit, kind)}</span>
            <span className="flex shrink-0 flex-col items-end leading-tight">
              {delta != null && <span className={`text-[11px] font-bold ${delta > 0.0005 ? 'text-success' : delta < -0.0005 ? 'text-danger' : 'text-muted'}`}>{formatDelta(delta)}</span>}
              {volume && <span className="text-[11px] text-muted">{volume}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
