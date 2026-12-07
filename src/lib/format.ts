import type { Settings } from '@/db/types'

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
