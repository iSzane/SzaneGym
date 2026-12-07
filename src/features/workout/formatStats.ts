import type { PerformedSet } from '@/domain/progression'
import { formatNumber, kgToDisplay } from '@/lib/format'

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

/**
 * Letztes Training einer Übung in einer Zeile:
 * „45 kg × 8 · 8 · 6“ (gleiches Gewicht) bzw. „45 × 8 · 47,5 × 6“ (wechselndes Gewicht) bzw. „8 · 8 · 6 Wdh.“ (Körpergewicht).
 */
export function formatLastSets(sets: PerformedSet[], unit: 'kg' | 'lbs'): string {
  if (sets.length === 0) return ''
  const w = (kg: number) => formatNumber(Math.round(kgToDisplay(kg, unit) * 10) / 10)
  if (sets.every((x) => x.weight === 0)) return `${sets.map((x) => x.reps).join(' · ')} Wdh.`
  if (sets.every((x) => x.weight === sets[0]!.weight)) return `${w(sets[0]!.weight)} ${unit} × ${sets.map((x) => x.reps).join(' · ')}`
  return sets.map((x) => `${w(x.weight)} × ${x.reps}`).join(' · ')
}
