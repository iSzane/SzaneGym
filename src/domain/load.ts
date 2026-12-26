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

/**
 * Bewegtes Volumen eines Satzes in kg: (Last + Eigengewicht des Geräts) × Wdh. Halteübungen bewegen nichts.
 * Einzige Stelle für diese Rechnung – Übung, Training und Gesamtstatistik zeigen so dieselben Zahlen.
 */
export function setVolume(kind: LoadKind, weight: number | undefined, reps: number, bodyweight: number | undefined, baseWeight = 0): number {
  return kind === 'time' ? 0 : (effectiveLoad(kind, weight, bodyweight) + baseWeight) * reps
}

/** Wert eines Satzes für Vergleiche: das Volumen – bei Halteübungen die Sekunden */
export function setAmount(kind: LoadKind, weight: number | undefined, reps: number, bodyweight: number | undefined, baseWeight = 0): number {
  return kind === 'time' ? reps : setVolume(kind, weight, reps, bodyweight, baseWeight)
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

export interface ComparedSet {
  weight: number | undefined
  reps: number
}

/**
 * Leistung einer Übung ggü. dem letzten Training: Satz 1 mit Satz 1, Satz 2 mit Satz 2 …, davon der Durchschnitt.
 * Es zählen nur Sätze, die es beide Male gab – mehr oder weniger Sätze verfälschen den Vergleich so nicht.
 * Noch offene Sätze stehen als undefined an ihrer Stelle. null = nichts zu vergleichen.
 */
export function compareSets(
  metric: ScoreMetric,
  kind: LoadKind,
  now: (ComparedSet | undefined)[],
  before: ComparedSet[],
  bodyweightNow?: number,
  bodyweightBefore = bodyweightNow,
): { now: number; before: number; pct: number } | null {
  let sumNow = 0
  let sumBefore = 0
  let count = 0
  before.forEach((b, i) => {
    const n = now[i]
    if (!n) return
    sumNow += setScore(metric, kind, n.weight, n.reps, bodyweightNow)
    sumBefore += setScore(metric, kind, b.weight, b.reps, bodyweightBefore)
    count++
  })
  return sumBefore > 0 ? { now: sumNow / count, before: sumBefore / count, pct: sumNow / sumBefore - 1 } : null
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
 * Aufwärmschema: ein Satz 80 % × 5, zwei Sätze 40 % × 8 und 80 % × 5, ab drei Sätzen gleichmäßig von 40 auf 80 %
 * mit fallenden Wdh. Grundlage: Ribeiro 2020 (40 % + 80 %) und Viveiros 2024 (80 % × 5), siehe Doku 5.6.
 */
function warmupScheme(count: number): { pct: number; reps: number }[] {
  if (count === 1) return [{ pct: 0.8, reps: 5 }]
  const reps = count === 2 ? [8, 5] : count === 3 ? [8, 5, 3] : [8, 6, 4, 3, 2]
  return Array.from({ length: count }, (_, i) => ({
    pct: 0.4 + (0.4 * i) / (count - 1),
    reps: reps[Math.min(i, reps.length - 1)]!,
  }))
}

/**
 * Verteilt die Wunschgewichte auf einstellbare Gewichte (beide aufsteigend): möglichst nah dran, nie fallend und
 * nur dann doppelt, wenn es weniger Gewichte als Sätze gibt.
 */
function pickWeights(wanted: number[], options: number[]): number[] {
  const DUPLICATE = 1e6
  let best = options.map((o) => ({ cost: Math.abs(o - wanted[0]!), picks: [o] }))
  for (const target of wanted.slice(1)) {
    best = options.map((o, j) => {
      let from = best[j]!
      let cost = from.cost + DUPLICATE
      for (const b of best.slice(0, j)) if (b.cost < cost) [from, cost] = [b, b.cost]
      return { cost: cost + Math.abs(o - target), picks: [...from.picks, o] }
    })
  }
  return best.reduce((a, b) => (b.cost < a.cost - 1e-9 ? b : a)).picks
}

/**
 * Aufwärmsätze zum Arbeitsgewicht. `base` = Eigengewicht des Geräts (Schlitten/Stange): die Prozente beziehen sich auf
 * die tatsächlich bewegte Last, eingetragen wird weiter nur das aufgelegte Gewicht.
 * Körpergewicht: keine Zusatzlast, eine Unterstützung bleibt erhalten.
 */
export function warmupTargets(count: number, workingWeight: number | undefined, kind: LoadKind, step: number, stack?: number[], base = 0): { weight?: number; reps: number }[] {
  if (count <= 0 || kind === 'time') return []
  const scheme = warmupScheme(count)
  if (kind === 'bodyweight') {
    const weight = workingWeight != null && workingWeight < 0 ? workingWeight : undefined
    return scheme.map(({ reps }) => ({ weight, reps }))
  }
  if (workingWeight == null || workingWeight <= 0) return scheme.map(({ reps }) => ({ weight: undefined, reps }))
  // Einstellbare Gewichte unter dem Arbeitsgewicht: echte Gerätestufen, sonst Vielfache des Gewichtsschritts
  const s = step > 0 ? step : 2.5
  const options = stack?.length
    ? stack.filter((w) => w > 0 && w < workingWeight)
    : Array.from({ length: Math.ceil(workingWeight / s) }, (_, i) => Math.round((i + 1) * s * 100) / 100).filter((w) => w < workingWeight)
  // Nichts Leichteres einstellbar → mit dem Arbeitsgewicht aufwärmen
  if (options.length === 0) return scheme.map(({ reps }) => ({ weight: workingWeight, reps }))
  const weights = pickWeights(scheme.map(({ pct }) => (workingWeight + base) * pct - base), options)
  return scheme.map(({ reps }, i) => ({ weight: weights[i], reps }))
}

/** Anteil eines Aufwärmgewichts am Arbeitsgewicht in % (bewegte Last inkl. Eigengewicht des Geräts) */
export function warmupPercent(weight: number | undefined, workingWeight: number | undefined, kind: LoadKind, base = 0): number | undefined {
  if (kind !== 'weight' || weight == null || workingWeight == null || workingWeight <= 0) return undefined
  return Math.round(((weight + base) / (workingWeight + base)) * 100)
}
