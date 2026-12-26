import type { Settings } from '@/db/types'
import { displayStep, displayToKg, formatNumber } from './format'

const STEPS = { kg: [1, 1.25, 2, 2.5, 4, 5, 10, 20], lbs: [2.5, 5, 10, 25, 45] } as const

export interface WeightStepOption {
  /** Schritt in kg, wie er gespeichert wird */
  kg: number
  /** „2,5 kg“ bzw. „5 lbs“ */
  label: string
  selected: boolean
}

/** Auswahl „Gewichtsschritt“ in der eingestellten Einheit. Ein abweichender eigener Wert steht mit in der Liste. */
export function weightStepOptions(currentKg: number, unit: Settings['unit']): WeightStepOption[] {
  const current = unit === 'kg' ? currentKg : displayStep(currentKg, unit)
  const values = [...new Set<number>([...STEPS[unit], ...(current > 0 ? [current] : [])])].sort((a, b) => a - b)
  return values.map((v) => ({ kg: v === current ? currentKg : displayToKg(v, unit), label: `${formatNumber(v)} ${unit}`, selected: v === current }))
}
