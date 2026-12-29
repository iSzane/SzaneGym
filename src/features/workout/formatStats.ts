import type { PerformedSet } from '@/domain/progression'
import { setVolume, type LoadKind } from '@/domain/load'
import { formatLoad, formatNumber, kgToDisplay } from '@/lib/format'

/** +3,1 % · −2,0 % · ±0 % */
export function formatDelta(d: number): string {
  const pct = Math.round(d * 1000) / 10
  if (pct === 0) return '±0 %'
  return `${pct > 0 ? '+' : '−'}${Math.abs(pct).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
}

/** 52 min · 1 h 05 min */
export function formatDuration(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return `${min} min`
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
}

/** Gesamtsumme der Arbeitssätze (Gewicht × Wdh.): „1.040 kg“; leer, wenn es nichts zu summieren gibt */
export function formatSessionVolume(sets: PerformedSet[], unit: 'kg' | 'lbs', kind: LoadKind, bodyweight: number | undefined): string {
  const kg = sets.reduce((sum, s) => sum + setVolume(kind, s.weight, s.reps, bodyweight), 0)
  return kg > 0 ? `${formatNumber(Math.round(kgToDisplay(kg, unit)))} ${unit}` : ''
}

/**
 * Letztes Training einer Übung in einer Zeile:
 * „45 kg × 8 · 8 · 6“ (gleiches Gewicht) bzw. „45 × 8 · 47,5 × 6“ (wechselndes Gewicht) bzw. „8 · 8 · 6 Wdh.“ (Körpergewicht),
 * „KG −20 kg × 8 · 8“ (unterstützt) und „45 · 40 s“ (Halteübung).
 */
export function formatLastSets(sets: PerformedSet[], unit: 'kg' | 'lbs', kind: LoadKind = 'weight'): string {
  if (sets.length === 0) return ''
  const reps = sets.map((x) => x.reps).join(' · ')
  if (kind === 'time') return `${reps} s`
  if (sets.every((x) => x.weight === 0)) return `${reps} Wdh.`
  if (sets.every((x) => x.weight === sets[0]!.weight)) return `${formatLoad(kind, sets[0]!.weight, unit)} × ${reps}`
  return sets.map((x) => `${formatLoad(kind, x.weight, unit, true)} × ${x.reps}`).join(' · ')
}
