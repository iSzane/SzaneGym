// Eine Übung im laufenden Training: Daten und reine Auswertungen (Rekorde, Vergleich, Status).
import type { Exercise, WorkoutExercise, WorkoutSet } from '@/db/types'
import { compareSets, effectiveLoad, scoreMetric, type LoadKind } from '@/domain/load'
import { e1rm, type PerformedSet } from '@/domain/progression'
import { formatSigned, kgToDisplay } from '@/lib/format'

export interface Row {
  we: WorkoutExercise
  exercise: Exercise | undefined
  sets: WorkoutSet[]
  last: PerformedSet[]
  kind: LoadKind
  /** Beste Werte aller früheren Trainings (null = noch nie trainiert) – für „PR“ schon während des Trainings */
  prior: { e1rm: number; load: number } | null
  /** Notiz aus einem früheren Training dieser Übung */
  lastNote?: { note: string; at: number }
}

/** Persönliche Rekorde schon im laufenden Training: Sätze, die den bisherigen Bestwert (früher + heute) übertreffen */
export function prSetIds(row: Row, bodyweight: number | undefined): Set<string> {
  const ids = new Set<string>()
  if (!row.prior || row.kind === 'time') return ids
  let bestE = row.prior.e1rm
  let bestL = row.prior.load
  const done = row.sets.filter((s) => s.setType === 'working' && s.completedAt && s.actualReps).sort((a, b) => a.completedAt! - b.completedAt!)
  for (const s of done) {
    const load = effectiveLoad(row.kind, s.actualWeight, bodyweight)
    const e = e1rm(load, s.actualReps!)
    if (load > 0 && (e > bestE + 0.001 || load > bestL + 0.001)) ids.add(s.id)
    bestE = Math.max(bestE, e)
    bestL = Math.max(bestL, load)
  }
  return ids
}

/** Absolute Veränderung: kg beim geschätzten 1RM, Wdh. bzw. Sekunden bei Körpergewicht/Halteübungen */
export function formatTrendAbs(diff: number, kind: LoadKind, hasBodyweight: boolean, unit: 'kg' | 'lbs'): string {
  const metric = scoreMetric(kind, hasBodyweight)
  const v = metric === 'e1rm' ? kgToDisplay(diff, unit) : diff
  const n = formatSigned(Math.round(v * 10) / 10)
  return `${n} ${metric === 'e1rm' ? unit : metric === 'seconds' ? 's' : 'Wdh.'}`
}

/** Gesamtvergleich einer Übung wie „Leistung“ der Einheit: erledigte Sätze ggü. den gleichen Sätzen vom letzten Training */
export function exerciseTrend(row: Row, bodyweight: number | undefined): { now: number; before: number; pct: number } | null {
  const sets = row.sets.filter((s) => s.setType === 'working').map((s) => (s.completedAt ? { weight: s.actualWeight, reps: s.actualReps ?? 0 } : undefined))
  return compareSets(scoreMetric(row.kind, bodyweight != null), row.kind, sets, row.last, bodyweight)
}

const anyDone = (r: Row) => r.sets.some((s) => s.completedAt)
/** Fertig: alle Sätze erledigt – oder angefangen und den Rest übersprungen (die übersprungenen Sätze zählen nicht) */
export const isDone = (r: Row): boolean => r.sets.length > 0 && (r.sets.every((s) => s.completedAt) || (!!r.we.skipped && anyDone(r)))
/** Abgeschlossen, aber mit übersprungenen Sätzen → orange statt grün */
export const isPartial = (r: Row): boolean => !!r.we.skipped && anyDone(r) && r.sets.some((s) => !s.completedAt)
/** Ganz übersprungen, kein Satz gemacht */
export const isSkipped = (r: Row): boolean => !!r.we.skipped && !anyDone(r)
