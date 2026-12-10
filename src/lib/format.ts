import type { Settings } from '@/db/types'
import type { LoadKind, ScoreMetric } from '@/domain/load'

const KG_PER_LB = 0.45359237

export function kgToDisplay(kg: number, unit: Settings['unit']): number {
  return unit === 'kg' ? kg : Math.round((kg / KG_PER_LB) * 2) / 2
}

export function displayToKg(value: number, unit: Settings['unit']): number {
  return unit === 'kg' ? value : Math.round(value * KG_PER_LB * 100) / 100
}

/** Gewichtsschritt in der Anzeige-Einheit: bei lbs auf runde Schritte (2,5 kg → 5 lbs statt 5,5) */
export function displayStep(stepKg: number, unit: Settings['unit']): number {
  if (unit === 'kg') return Math.max(stepKg, 0.5)
  return Math.max(1, Math.round(stepKg / KG_PER_LB / 2.5) * 2.5)
}

export function formatNumber(n: number): string {
  return n.toLocaleString('de-DE', { maximumFractionDigits: 2 })
}

export function formatWeight(kg: number, unit: Settings['unit']): string {
  return `${formatNumber(kgToDisplay(kg, unit))} ${unit}`
}

export function formatRest(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function formatReps(min: number, max: number): string {
  return min === max ? String(min) : `${min}–${max}`
}

/** Zahl mit Vorzeichen: „+10“, „−20“, „0“ */
export function formatSigned(n: number): string {
  if (n === 0) return '0'
  return `${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))}`
}

/**
 * Gewicht eines Satzes je nach Übungsart: „45 kg“ · Körpergewicht nur das Zusatzgewicht „0 kg“, „+10 kg“, „−20 kg“ · Halteübung „“.
 * short: ohne Einheit („45“) für enge Spalten (Körpergewicht behält die Einheit, damit das Vorzeichen eindeutig bleibt).
 */
export function formatLoad(kind: LoadKind, kg: number | undefined, unit: Settings['unit'], short = false): string {
  if (kind === 'time') return ''
  if (kind === 'bodyweight') {
    const v = kg ? Math.round(kgToDisplay(kg, unit) * 100) / 100 : 0
    // Nur das Zusatzgewicht (bzw. die Unterstützung); 0 = reines Körpergewicht
    return v === 0 ? `0 ${unit}` : `${formatSigned(v)} ${unit}`
  }
  if (kg == null) return '–'
  // Zwei Nachkommastellen: Gerätestufen wie 21,25 kg sollen exakt dastehen
  const v = formatNumber(kgToDisplay(kg, unit))
  return short ? v : `${v} ${unit}`
}

/** Wdh. bzw. Sekunden: „8“ · „45 s“ */
export function formatAmount(kind: LoadKind, reps: number | undefined): string {
  if (reps == null) return '–'
  return kind === 'time' ? `${reps} s` : String(reps)
}

/** Spanne „6–12“ bzw. „30–60 s“ */
export function formatRepRange(kind: LoadKind, min: number, max: number): string {
  const r = formatReps(min, max)
  return kind === 'time' ? `${r} s` : r
}

/** Ein Satz in einer Zeile: „45 kg × 8“ · „KG × 12“ · „KG −20 kg × 8“ · „45 s“ */
export function formatSet(kind: LoadKind, kg: number | undefined, reps: number, unit: Settings['unit']): string {
  if (kind === 'time') return `${reps} s`
  return `${formatLoad(kind, kg, unit)} × ${reps}`
}

/** Leistungswert je Messgröße: „112 kg“ (1RM) · „14 Wdh.“ · „60 s“ */
export function formatScore(metric: ScoreMetric, value: number, unit: Settings['unit']): string {
  if (metric === 'seconds') return `${Math.round(value)} s`
  if (metric === 'reps') return `${Math.round(value)} Wdh.`
  return `${formatNumber(Math.round(kgToDisplay(value, unit) * 10) / 10)} ${unit}`
}

export const METRIC_LABELS: Record<ScoreMetric, string> = {
  e1rm: 'geschätztes 1RM',
  reps: 'beste Wdh.',
  seconds: 'beste Zeit',
}
