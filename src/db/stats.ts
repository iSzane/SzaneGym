// Auswertungen für Startseite, Pläne und Fortschritt – KONZEPT.md Kap. 3.1 F.
import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Muscle, Workout, WorkoutSet } from './types'
import { MUSCLES } from './types'
import { e1rm } from '@/domain/progression'

export const DAY_MS = 86_400_000

export interface WorkoutSummary {
  workout: Workout
  durationMs: number
  volume: number
  setCount: number
  exerciseCount: number
  records: number
  /** Ø Veränderung des besten e1RM je Übung ggü. dem vorherigen Training dieser Übung (null = kein Vergleich) */
  delta: number | null
}

const bestE1rm = (sets: WorkoutSet[]) =>
  Math.max(0, ...sets.filter((s) => s.setType === 'working' && s.actualReps).map((s) => e1rm(s.actualWeight ?? 0, s.actualReps!)))

/**
 * Zusammenfassungen aller abgeschlossenen Trainings, neueste zuerst.
 * Lädt alles auf einmal – bei zwei Nutzern mit ein paar hundert Trainings völlig ausreichend.
 */
export async function workoutSummaries(db: SzaneGymDB = defaultDb): Promise<WorkoutSummary[]> {
  const workouts = (await db.workouts.orderBy('startedAt').toArray()).filter((w) => w.endedAt)
  const wes = await db.workoutExercises.toArray()
  const sets = await db.workoutSets.toArray()
  const records = await db.personalRecords.toArray()

  const setsByWe = new Map<string, WorkoutSet[]>()
  for (const s of sets) {
    if (!s.completedAt) continue
    const list = setsByWe.get(s.workoutExerciseId) ?? []
    list.push(s)
    setsByWe.set(s.workoutExerciseId, list)
  }
  const recordSetIds = new Set(records.map((r) => r.workoutSetId))
  // Erste Rekordzeile je Übung ist nur die Basis, kein echter Rekord
  const firstRecordIds = new Set<string>()
  const seen = new Set<string>()
  for (const r of [...records].sort((a, b) => a.achievedAt - b.achievedAt)) {
    const k = `${r.exerciseId}:${r.type}`
    if (!seen.has(k)) {
      seen.add(k)
      firstRecordIds.add(r.workoutSetId)
    }
  }

  const lastBest = new Map<string, number>() // exerciseId → bestes e1RM des letzten Trainings
  const result: WorkoutSummary[] = []
  for (const w of workouts) {
    const own = wes.filter((we) => we.workoutId === w.id)
    let volume = 0
    let setCount = 0
    let recordCount = 0
    const deltas: number[] = []
    for (const we of own) {
      const done = setsByWe.get(we.id) ?? []
      setCount += done.length
      for (const s of done) if (s.setType !== 'warmup') volume += (s.actualWeight ?? 0) * (s.actualReps ?? 0)
      if (done.some((s) => recordSetIds.has(s.id) && !firstRecordIds.has(s.id))) recordCount++
      const best = bestE1rm(done)
      const prev = lastBest.get(we.exerciseId)
      if (best > 0) {
        if (prev) deltas.push(best / prev - 1)
        lastBest.set(we.exerciseId, best)
      }
    }
    result.push({
      workout: w,
      durationMs: (w.endedAt ?? w.startedAt) - w.startedAt,
      volume,
      setCount,
      exerciseCount: own.length,
      records: recordCount,
      delta: deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null,
    })
  }
  return result.reverse()
}

export interface PeriodStats {
  workouts: number
  records: number
  /** Ø Leistungsveränderung (null = noch kein Vergleich möglich) */
  delta: number | null
}

export function periodStats(summaries: WorkoutSummary[], sinceMs: number): PeriodStats {
  const inPeriod = summaries.filter((s) => s.workout.startedAt >= sinceMs)
  const deltas = inPeriod.map((s) => s.delta).filter((d): d is number => d != null)
  return {
    workouts: inPeriod.length,
    records: inPeriod.reduce((a, s) => a + s.records, 0),
    delta: deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null,
  }
}

export interface OverallStats {
  workouts: number
  /** bewegtes Gewicht gesamt (kg, ohne Aufwärmsätze) */
  volume: number
  totalMs: number
  avgMs: number
  sets: number
  records: number
  /** Ø Einheiten pro Woche in den letzten 8 Wochen (inkl. der laufenden) */
  perWeek: number
  /** Wochen in Folge mit mindestens einer Einheit – zählt ab dieser oder (falls diese noch leer ist) letzter Woche */
  weekStreak: number
  /** Einheiten je Woche, älteste zuerst (Wochenbeginn Montag) */
  weeks: { start: number; count: number }[]
}

/** Gesamtauswertung über alle abgeschlossenen Trainings (summaries wie von workoutSummaries) */
export function overallStats(summaries: WorkoutSummary[], weekCount = 12, now = new Date()): OverallStats {
  // Wochenanfänge rückwärts – per setDate, damit Zeitumstellungen nicht stören
  const starts: number[] = []
  const d = new Date(startOfWeek(now))
  const needed = Math.max(weekCount, 8)
  for (let i = 0; i < needed; i++) {
    starts.unshift(d.getTime())
    d.setDate(d.getDate() - 7)
  }
  const countIn = (start: number, end: number) => summaries.filter((s) => s.workout.startedAt >= start && s.workout.startedAt < end).length
  const counts = starts.map((start, i) => ({ start, count: countIn(start, starts[i + 1] ?? Infinity) }))

  // Serie: eigene Schleife, damit sie auch länger als das Diagramm sein kann
  const weekOf = new Set(summaries.map((s) => startOfWeek(new Date(s.workout.startedAt))))
  const cursor = new Date(startOfWeek(now))
  if (!weekOf.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7)
  let weekStreak = 0
  while (weekOf.has(cursor.getTime())) {
    weekStreak++
    cursor.setDate(cursor.getDate() - 7)
  }

  const totalMs = summaries.reduce((a, s) => a + s.durationMs, 0)
  return {
    workouts: summaries.length,
    volume: summaries.reduce((a, s) => a + s.volume, 0),
    totalMs,
    avgMs: summaries.length ? totalMs / summaries.length : 0,
    sets: summaries.reduce((a, s) => a + s.setCount, 0),
    records: summaries.reduce((a, s) => a + s.records, 0),
    perWeek: Math.round((counts.slice(-8).reduce((a, w) => a + w.count, 0) / 8) * 10) / 10,
    weekStreak,
    weeks: counts.slice(-weekCount),
  }
}

export interface SeriesPoint {
  at: number
  e1rm: number
  weight: number
  reps: number
}

/** Bestes e1RM je Training für eine Übung, chronologisch. */
export async function exerciseSeries(exerciseId: string, db: SzaneGymDB = defaultDb): Promise<SeriesPoint[]> {
  const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  const workouts = await db.workouts.bulkGet(wes.map((we) => we.workoutId))
  const points: SeriesPoint[] = []
  for (const [i, we] of wes.entries()) {
    const w = workouts[i]
    if (!w?.endedAt) continue
    const sets = (await db.workoutSets.where('workoutExerciseId').equals(we.id).toArray()).filter(
      (s) => s.completedAt && s.setType === 'working' && s.actualReps,
    )
    if (!sets.length) continue
    const top = sets.reduce((a, b) => (e1rm(b.actualWeight ?? 0, b.actualReps!) > e1rm(a.actualWeight ?? 0, a.actualReps!) ? b : a))
    points.push({ at: w.startedAt, e1rm: e1rm(top.actualWeight ?? 0, top.actualReps!), weight: top.actualWeight ?? 0, reps: top.actualReps! })
  }
  return points.sort((a, b) => a.at - b.at)
}

export interface ExerciseOverview {
  exerciseId: string
  name: string
  sessions: number
  lastAt: number
  best: SeriesPoint
  /** Bester Satz des letzten Trainings */
  last: SeriesPoint
  /** Veränderung erstes → letztes Training */
  change: number | null
}

export async function exerciseOverviews(db: SzaneGymDB = defaultDb): Promise<ExerciseOverview[]> {
  const ids = [...new Set((await db.workoutExercises.toArray()).map((we) => we.exerciseId))]
  const exs = await db.exercises.bulkGet(ids)
  const out: ExerciseOverview[] = []
  for (const [i, id] of ids.entries()) {
    const series = await exerciseSeries(id, db)
    if (!series.length) continue
    const first = series[0]!
    const last = series[series.length - 1]!
    out.push({
      exerciseId: id,
      name: exs[i]?.name ?? '?',
      sessions: series.length,
      lastAt: last.at,
      best: series.reduce((a, b) => (b.e1rm > a.e1rm ? b : a)),
      last,
      change: series.length > 1 && first.e1rm > 0 ? last.e1rm / first.e1rm - 1 : null,
    })
  }
  return out.sort((a, b) => b.lastAt - a.lastAt)
}

/** Montag 00:00 der aktuellen Woche */
export function startOfWeek(now = new Date()): number {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** Kürzel eines Trainingstags: das eigene, sonst automatisch aus dem Namen */
export function dayLabel(day: { name: string; shortLabel?: string }): string {
  return day.shortLabel?.trim() || dayShortLabel(day.name)
}

/** Kurzlabel für einen Trainingstag: „Oberkörper A“ → „OK“, „Push“ → „PUS“ */
export function dayShortLabel(name: string): string {
  const m = /^(\p{L})\p{L}*körper/iu.exec(name)
  if (m) return `${m[1]!.toUpperCase()}K`
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join('')
  return (words[0] ?? '?').slice(0, 3).toUpperCase()
}

/** „heute“, „gestern“, „vor 3 T.“, „vor 2 W.“ */
export function relativeDay(at: number, now = Date.now()): string {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const days = Math.round((today.getTime() - new Date(at).setHours(0, 0, 0, 0)) / DAY_MS)
  if (days <= 0) return 'heute'
  if (days === 1) return 'gestern'
  if (days < 14) return `vor ${days} T.`
  if (days < 60) return `vor ${Math.round(days / 7)} W.`
  return `vor ${Math.round(days / 30)} Mon.`
}

/** Zielkorridor harter Sätze pro Muskel und Woche (KONZEPT.md Kap. 2) */
export const VOLUME_MIN = 10
export const VOLUME_MAX = 20

export type VolumeStatus = 'low' | 'ok' | 'high'

export function volumeStatus(sets: number): VolumeStatus {
  return sets < VOLUME_MIN ? 'low' : sets > VOLUME_MAX ? 'high' : 'ok'
}

export type MuscleMapStatus = 'none' | 'low' | 'under' | 'ok' | 'high'

/** Einfärbung der Muskel-Map nach Sätzen pro Woche: 0 · unter 5 · 5–9 · 10–20 (Ziel) · über 20 */
export function muscleMapStatus(sets: number): MuscleMapStatus {
  if (sets <= 0) return 'none'
  if (sets < 5) return 'low'
  if (sets < VOLUME_MIN) return 'under'
  return sets <= VOLUME_MAX ? 'ok' : 'high'
}

export interface MuscleVolume {
  muscle: Muscle
  /** Arbeitssätze: Hauptmuskel zählt voll, weitere Muskeln halb */
  sets: number
}

/** Wochenvolumen pro Muskelgruppe für die Woche ab weekStart (Montag 00:00), nur abgeschlossene Trainings. */
export async function weeklyVolume(weekStart: number, db: SzaneGymDB = defaultDb): Promise<MuscleVolume[]> {
  // Wochenende per Kalender – eine Woche mit Zeitumstellung hat 167 bzw. 169 Stunden
  const end = new Date(weekStart)
  end.setDate(end.getDate() + 7)
  return muscleVolume(weekStart, end.getTime(), db)
}

/**
 * Harte Sätze pro Woche je Muskel über die letzten `days` Tage (rollierend bis jetzt).
 * Bei mehr als 7 Tagen der Wochendurchschnitt – z. B. 28 Tage → Summe / 4. Grundlage der Muskel-Map.
 */
export async function rollingMuscleVolume(days: number, now = Date.now(), db: SzaneGymDB = defaultDb): Promise<MuscleVolume[]> {
  const totals = await muscleVolume(now - days * DAY_MS, now + 1, db)
  const weeks = Math.max(1, days / 7)
  return totals.map((v) => ({ muscle: v.muscle, sets: Math.round((v.sets / weeks) * 10) / 10 }))
}

/** Arbeitssätze pro Muskel im Zeitraum [from, to): Hauptmuskel zählt voll, weitere Muskeln halb. */
export async function muscleVolume(from: number, to: number, db: SzaneGymDB = defaultDb): Promise<MuscleVolume[]> {
  const workouts = (await db.workouts.where('startedAt').between(from, to, true, false).toArray()).filter((w) => w.endedAt)
  const totals = new Map<Muscle, number>(MUSCLES.map((m) => [m, 0]))
  if (workouts.length) {
    const wes = await db.workoutExercises.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray()
    const exs = new Map((await db.exercises.bulkGet([...new Set(wes.map((we) => we.exerciseId))])).filter(Boolean).map((e) => [e!.id, e!]))
    for (const we of wes) {
      const ex = exs.get(we.exerciseId)
      if (!ex) continue
      const count = (await db.workoutSets.where('workoutExerciseId').equals(we.id).toArray()).filter((x) => x.completedAt && x.setType === 'working').length
      if (!count) continue
      totals.set(ex.primaryMuscle, (totals.get(ex.primaryMuscle) ?? 0) + count)
      for (const m of ex.secondaryMuscles) totals.set(m, (totals.get(m) ?? 0) + count * 0.5)
    }
  }
  return [...totals].map(([muscle, sets]) => ({ muscle, sets })).sort((a, b) => b.sets - a.sets)
}

/** „heute“, „gestern“, „vor 5 Tagen“, „vor 2 Wochen“, „vor 3 Monaten“ */
export function relativeDayLong(at: number, now = Date.now()): string {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const days = Math.round((today.getTime() - new Date(at).setHours(0, 0, 0, 0)) / DAY_MS)
  if (days <= 0) return 'heute'
  if (days === 1) return 'gestern'
  if (days < 14) return `vor ${days} Tagen`
  if (days < 60) return `vor ${Math.round(days / 7)} Wochen`
  const months = Math.round(days / 30)
  return months === 1 ? 'vor 1 Monat' : `vor ${months} Monaten`
}

/** Wann wurde der Trainingstag zuletzt absolviert? (undefined = noch nie) */
export async function lastDoneAt(planDayId: string, db: SzaneGymDB = defaultDb): Promise<number | undefined> {
  const done = (await db.workouts.where('planDayId').equals(planDayId).toArray()).filter((w) => w.endedAt)
  return done.length ? Math.max(...done.map((w) => w.startedAt)) : undefined
}
