import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { exerciseHistory, type ExerciseSession } from '@/db/workouts'
import { relativeDay } from '@/db/stats'
import { e1rm } from '@/domain/progression'
import { formatDelta, formatLastSets } from './formatStats'

/** Leistung einer Einheit: bestes geschätztes 1RM – bei Körpergewichtsübungen die Summe der Wiederholungen */
export function sessionScore(s: ExerciseSession): number {
  const best = Math.max(0, ...s.sets.map((x) => e1rm(x.weight, x.reps)))
  return best > 0 ? best : s.sets.reduce((a, x) => a + x.reps, 0)
}

/**
 * Die letzten Trainings einer Übung im Vergleich: Datum, Sätze und Veränderung zur jeweils vorherigen Einheit.
 * Laufende Trainings sind nicht enthalten (exerciseHistory nimmt nur abgeschlossene).
 */
export function RecentSessions({ exerciseId, unit, limit = 5, className = '' }: { exerciseId: string; unit: 'kg' | 'lbs'; limit?: number; className?: string }) {
  // Eine Einheit mehr laden, damit auch die älteste angezeigte einen Vergleich hat
  const sessions = useLiveQuery(() => exerciseHistory(exerciseId, db, { limit: limit + 1 }), [exerciseId, limit])
  if (!sessions) return null
  if (sessions.length === 0) return <p className={`text-xs text-muted ${className}`}>Noch keine früheren Trainings mit dieser Übung.</p>

  return (
    <ul className={`divide-y divide-border/60 tabular-nums ${className}`} aria-label="Letzte Trainings dieser Übung">
      {sessions.slice(0, limit).map((s, i) => {
        const prev = sessions[i + 1]
        const delta = prev ? sessionScore(s) / sessionScore(prev) - 1 : null
        const d = new Date(s.workout.startedAt)
        return (
          <li key={s.workout.id} className="flex items-center gap-2.5 py-1.5">
            <span className="flex w-[52px] shrink-0 flex-col leading-tight">
              <span className="text-[12px] font-bold">{d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</span>
              <span className="text-[10px] text-muted">{relativeDay(s.workout.startedAt)}</span>
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{formatLastSets(s.sets, unit)}</span>
            <span
              className={`shrink-0 text-[11px] font-bold ${delta == null ? 'text-muted' : delta > 0.0005 ? 'text-success' : delta < -0.0005 ? 'text-warn' : 'text-muted'}`}
            >
              {delta == null ? '' : formatDelta(delta)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
