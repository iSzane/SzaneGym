// Gewicht, Körpergewicht und Halteübungen – wie ein Satz erfasst, angezeigt und ausgewertet wird.
import type { BodyEntry, Exercise } from '@/db/types'
import { e1rm } from './progression'

/**
 * weight     – normales Gewicht (≥ 0)
 * bodyweight – Körpergewicht; das Gewichtsfeld ist Zusatz (+) bzw. Unterstützung (−)
 * time       – Halteübung; „Wiederholungen“ sind Sekunden, kein Gewicht
 */
export type LoadKind = 'weight' | 'bodyweight' | 'time'

export function loadKind(ex: Pick<Exercise, 'equipment' | 'type'> | undefined): LoadKind {
  if (ex?.type === 'time') return 'time'
  if (ex?.equipment === 'bodyweight') return 'bodyweight'
  return 'weight'
}

/** Untergrenze des Gewichtsfelds: bei Körpergewicht sind Unterstützungen (negativ) erlaubt */
export function minWeight(kind: LoadKind): number {
  return kind === 'bodyweight' ? -300 : 0
}

/** Tatsächlich bewegte Last eines Satzes in kg (Körpergewicht + Zusatz). Ohne bekanntes Körpergewicht zählt nur der Zusatz. */
export function effectiveLoad(kind: LoadKind, weight: number | undefined, bodyweight: number | undefined): number {
  if (kind === 'time') return 0
  if (kind === 'bodyweight') return Math.max(0, (bodyweight ?? 0) + (weight ?? 0))
  return Math.max(0, weight ?? 0)
}

/** Wert eines Satzes für Vergleiche: bewegte Last × Wdh. – bei Halteübungen die Sekunden */
export function setAmount(kind: LoadKind, weight: number | undefined, reps: number, bodyweight: number | undefined): number {
  return kind === 'time' ? reps : effectiveLoad(kind, weight, bodyweight) * reps
}

/** Woran Leistung gemessen wird: geschätztes 1RM, bei Körpergewicht ohne Gewichtseintrag die Wdh., bei Halteübungen die Sekunden */
export type ScoreMetric = 'e1rm' | 'reps' | 'seconds'

export function scoreMetric(kind: LoadKind, hasBodyweight: boolean): ScoreMetric {
  if (kind === 'time') return 'seconds'
  if (kind === 'bodyweight' && !hasBodyweight) return 'reps'
  return 'e1rm'
}

/** Leistungswert eines Satzes passend zur Messgröße */
export function setScore(metric: ScoreMetric, kind: LoadKind, weight: number | undefined, reps: number, bodyweight: number | undefined): number {
  if (metric !== 'e1rm') return reps
  return e1rm(effectiveLoad(kind, weight, bodyweight), reps)
}

/** Körpergewicht zu einem Zeitpunkt: letzter Eintrag davor, sonst der früheste danach. Einträge beliebig sortiert. */
export function bodyweightAt(entries: Pick<BodyEntry, 'date' | 'weight'>[], at: number): number | undefined {
  let before: { date: number; weight: number } | undefined
  let after: { date: number; weight: number } | undefined
  for (const e of entries) {
    if (e.weight == null) continue
    if (e.date <= at) {
      if (!before || e.date > before.date) before = { date: e.date, weight: e.weight }
    } else if (!after || e.date < after.date) {
      after = { date: e.date, weight: e.weight }
    }
  }
  return (before ?? after)?.weight
}

/**
 * Aufwärmsätze vor dem ersten Arbeitssatz: steigendes Gewicht (40 → 80 %), fallende Wdh.
 * Körpergewicht: keine Zusatzlast, eine Unterstützung bleibt erhalten.
 */
/**
 * Aufwärmsätze zum Arbeitsgewicht. `base` = Eigengewicht des Geräts (Schlitten/Stange): die Prozente beziehen sich auf
 * die tatsächlich bewegte Last, eingetragen wird weiter nur das aufgelegte Gewicht.
 */
export function warmupTargets(count: number, workingWeight: number | undefined, kind: LoadKind, step: number, stack?: number[], base = 0): { weight?: number; reps: number }[] {
  if (count <= 0 || kind === 'time') return []
  const reps = [10, 6, 4, 3, 2]
  return Array.from({ length: count }, (_, i) => {
    let weight: number | undefined
    if (kind === 'bodyweight') {
      weight = workingWeight != null && workingWeight < 0 ? workingWeight : undefined
    } else if (workingWeight != null && workingWeight > 0) {
      const pct = count === 1 ? 0.5 : 0.4 + (0.4 * i) / (count - 1)
      const s = step > 0 ? step : 2.5
      const plates = (workingWeight + base) * pct - base
      const free = Math.max(s, Math.round(Math.round(plates / s) * s * 100) / 100)
      // Gerät mit Stufen: nächstliegende echte Stufe (nie über dem Arbeitsgewicht)
      const options = stack?.filter((w) => w < workingWeight)
      weight = options && options.length > 0 ? options.reduce((best, w) => (Math.abs(w - free) < Math.abs(best - free) ? w : best)) : free
    }
    return { weight, reps: reps[Math.min(i, reps.length - 1)]! }
  })
}
