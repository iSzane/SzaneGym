// Auswertungen für Startseite, Pläne und Fortschritt – KONZEPT.md Kap. 3.1 F.
import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Muscle, Workout, WorkoutSet } from './types'
import { MUSCLES } from './types'
import { bodyweightAt, compareSets, effectiveLoad, loadKind, scoreMetric, setScore, type ComparedSet, type LoadKind, type ScoreMetric } from '@/domain/load'

export const DAY_MS = 86_400_000

export interface WorkoutSummary {
  workout: Workout
  durationMs: number
  volume: number
  setCount: number
  exerciseCount: number
  records: number
  /** Ø Veränderung je Übung ggü. dem vorherigen Training dieser Übung, Satz für Satz verglichen (null = kein Vergleich) */
  delta: number | null
}

/**
 * Zusammenfassungen aller abgeschlossenen Trainings, neueste zuerst.
 * Lädt alles auf einmal – bei zwei Nutzern mit ein paar hundert Trainings völlig ausreichend.
 */
export async function workoutSummaries(db: SzaneGymDB = defaultDb): Promise<WorkoutSummary[]> {
  const workouts = (await db.workouts.orderBy('startedAt').toArray()).filter((w) => w.endedAt)
  const wes = await db.workoutExercises.toArray()
  const sets = await db.workoutSets.toArray()
  const records = await db.personalRecords.toArray()
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
  const body = await db.bodyEntries.toArray()
  const hasBw = body.some((b) => b.weight != null)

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

  const lastSets = new Map<string, { sets: ComparedSet[]; bw: number | undefined }>() // exerciseId → Arbeitssätze des letzten Trainings
  const result: WorkoutSummary[] = []
  for (const w of workouts) {
    const own = wes.filter((we) => we.workoutId === w.id).sort((a, b) => a.orderIndex - b.orderIndex)
    // Kommt eine Übung im Training mehrfach vor, zählen ihre Sätze zusammen (wie in exerciseHistory)
    const working = new Map<string, ComparedSet[]>()
    let volume = 0
    let setCount = 0
    let recordCount = 0
    const deltas: number[] = []
    const bw = hasBw ? bodyweightAt(body, w.startedAt) : undefined
    for (const we of own) {
      const done = setsByWe.get(we.id) ?? []
      const kind = loadKind(exercises.get(we.exerciseId))
      setCount += done.length
      // Volumen = bewegte Last × Wdh. (Körpergewicht inkl. Körpergewicht, Halteübungen zählen nicht)
      for (const s of done) if (s.setType !== 'warmup') volume += (effectiveLoad(kind, s.actualWeight, bw) + (kind === 'time' ? 0 : (we.baseWeight ?? 0))) * (kind === 'time' ? 0 : (s.actualReps ?? 0))
      if (done.some((s) => recordSetIds.has(s.id) && !firstRecordIds.has(s.id))) recordCount++
      const compared = done
        .filter((s) => s.setType === 'working' && s.actualReps)
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((s) => ({ weight: s.actualWeight, reps: s.actualReps! }))
      if (compared.length) working.set(we.exerciseId, [...(working.get(we.exerciseId) ?? []), ...compared])
    }
    for (const [exerciseId, now] of working) {
      const kind = loadKind(exercises.get(exerciseId))
      const prev = lastSets.get(exerciseId)
      const delta = prev && compareSets(scoreMetric(kind, hasBw), kind, now, prev.sets, bw, prev.bw)
      if (delta) deltas.push(delta.pct)
      lastSets.set(exerciseId, { sets: now, bw })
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

export interface ExerciseSeries {
  kind: LoadKind
  /** Was `SeriesPoint.e1rm` misst: geschätztes 1RM, Wdh. (Körpergewicht ohne Gewichtseintrag) oder Sekunden */
  metric: ScoreMetric
  points: SeriesPoint[]
}

/** Bester Leistungswert je Training für eine Übung, chronologisch. `weight` ist das eingetragene Gewicht (bei Körpergewicht: Zusatz). */
export async function exerciseSeries(exerciseId: string, db: SzaneGymDB = defaultDb): Promise<ExerciseSeries> {
  const kind = loadKind(await db.exercises.get(exerciseId))
  const body = kind === 'bodyweight' ? await db.bodyEntries.toArray() : []
  const metric = scoreMetric(kind, body.some((x) => x.weight != null))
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
    const bw = kind === 'bodyweight' ? bodyweightAt(body, w.startedAt) : undefined
    const score = (x: WorkoutSet) => setScore(metric, kind, x.actualWeight, x.actualReps!, bw)
    const top = sets.reduce((p, q) => (score(q) > score(p) ? q : p))
    points.push({ at: w.startedAt, e1rm: score(top), weight: top.actualWeight ?? 0, reps: top.actualReps! })
  }
  return { kind, metric, points: points.sort((x, y) => x.at - y.at) }
}

export interface ExerciseOverview {
  exerciseId: string
  name: string
  kind: LoadKind
  metric: ScoreMetric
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
    const { kind, metric, points: series } = await exerciseSeries(id, db)
    if (!series.length) continue
    const first = series[0]!
    const last = series[series.length - 1]!
    out.push({
      exerciseId: id,
      name: exs[i]?.name ?? '?',
      kind,
      metric,
      sessions: series.length,
      lastAt: last.at,
      best: series.reduce((p, q) => (q.e1rm > p.e1rm ? q : p)),
      last,
      change: series.length > 1 && first.e1rm > 0 ? last.e1rm / first.e1rm - 1 : null,
    })
  }
  return out.sort((x, y) => y.lastAt - x.lastAt)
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
export const VOLUME_MIN = 6
export const VOLUME_MAX = 12

export type VolumeStatus = 'low' | 'ok' | 'high'

export function volumeStatus(sets: number): VolumeStatus {
  return sets < VOLUME_MIN ? 'low' : sets > VOLUME_MAX ? 'high' : 'ok'
}

export type MuscleMapStatus = 'none' | 'low' | 'under' | 'ok' | 'high'

/** Einfärbung der Muskel-Map nach Sätzen pro Woche: 0 · unter 3 · 3 bis unter 6 · 6–12 (Ziel) · über 12 */
export function muscleMapStatus(sets: number): MuscleMapStatus {
  if (sets <= 0) return 'none'
  if (sets < 3) return 'low'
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

/** Woher kommen die Sätze eines Muskels? Eine Zeile je Übung (mit den Trainings, in denen sie vorkam). */
export interface MuscleSource {
  exerciseId: string
  name: string
  primary: boolean
  /** Erledigte Arbeitssätze im Zeitraum (ungewichtet) */
  sets: number
  /** Beitrag zur Muskel-Map: pro Woche, Hilfsmuskel halb – die Summe ergibt den angezeigten Wert */
  value: number
  /** Trainings (Name, z. B. „A Tag“) mit Anzahl, neueste zuerst */
  workouts: { name: string; count: number }[]
}

export async function muscleSources(muscle: Muscle, days: number, now = Date.now(), db: SzaneGymDB = defaultDb): Promise<MuscleSource[]> {
  const weeks = Math.max(1, days / 7)
  const workouts = (await db.workouts.where('startedAt').between(now - days * DAY_MS, now + 1, true, false).toArray())
    .filter((w) => w.endedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
  if (!workouts.length) return []
  const wes = await db.workoutExercises.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray()
  const exs = new Map((await db.exercises.bulkGet([...new Set(wes.map((we) => we.exerciseId))])).filter(Boolean).map((e) => [e!.id, e!]))
  const order = new Map(workouts.map((w, i) => [w.id, i]))
  const byExercise = new Map<string, MuscleSource & { names: Map<string, number> }>()
  for (const we of [...wes].sort((a, b) => order.get(a.workoutId)! - order.get(b.workoutId)!)) {
    const ex = exs.get(we.exerciseId)
    if (!ex) continue
    const primary = ex.primaryMuscle === muscle
    if (!primary && !ex.secondaryMuscles.includes(muscle)) continue
    const count = (await db.workoutSets.where('workoutExerciseId').equals(we.id).toArray()).filter((x) => x.completedAt && x.setType === 'working').length
    if (!count) continue
    const src = byExercise.get(ex.id) ?? { exerciseId: ex.id, name: ex.name, primary, sets: 0, value: 0, workouts: [], names: new Map<string, number>() }
    src.sets += count
    const wName = workouts[order.get(we.workoutId)!]!.name
    src.names.set(wName, (src.names.get(wName) ?? 0) + 1)
    byExercise.set(ex.id, src)
  }
  return [...byExercise.values()]
    .map(({ names, ...s }) => ({
      ...s,
      value: Math.round(((s.sets * (s.primary ? 1 : 0.5)) / weeks) * 10) / 10,
      workouts: [...names].map(([name, count]) => ({ name, count })),
    }))
    .sort((a, b) => Number(b.primary) - Number(a.primary) || b.value - a.value || a.name.localeCompare(b.name, 'de'))
}

/** „heute“, „gestern“, „vor 5 Tagen“, „vor 2 Wochen“, „vor 3 Monaten“ */
/** Kalendertage seit dem Zeitpunkt (heute = 0) */
export function daysSince(at: number, now = Date.now()): number {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.round((today.getTime() - new Date(at).setHours(0, 0, 0, 0)) / DAY_MS)
}

/** Farbe für „zuletzt gemacht“: 0–2 Tage grün, 3 Tage gelb, ab 4 Tagen rot, noch nie grau */
export function recencyClass(days: number | null): string {
  if (days == null) return 'text-muted'
  if (days >= 4) return 'text-danger'
  if (days === 3) return 'text-yellow-300'
  return 'text-success'
}

export function relativeDayLong(at: number, now = Date.now()): string {
  const days = daysSince(at, now)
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
