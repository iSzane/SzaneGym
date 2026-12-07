// Startgewicht für Übungen, die noch nie trainiert wurden: Schätzung aus ähnlichen, schon trainierten Übungen.
import type { Equipment, ExerciseCategory, Muscle } from '@/db/types'
import { e1rm } from './progression'

/** Grobe Lastfaktoren relativ zur Langhantel (Hanteln: Gewicht je Hand). Nur zum Umrechnen zwischen Geräten. */
const EQUIPMENT_FACTOR: Record<Equipment, number> = {
  barbell: 1,
  smith: 0.9,
  machine: 0.9,
  ez_bar: 0.8,
  cable: 0.7,
  dumbbell: 0.4,
  bodyweight: 1,
}

/** Isolationsübungen sind bei gleichem Muskel deutlich leichter als Grundübungen */
const ISOLATION_FACTOR = 0.45

export interface StartTarget {
  equipment: Equipment
  category: ExerciseCategory
  primaryMuscle: Muscle
  repMax: number
  targetRir: number
  weightStep: number
}

export interface StartSource {
  equipment: Equipment
  category: ExerciseCategory
  primaryMuscle: Muscle
  /** Bestes geschätztes 1RM aus dem letzten Training (kg) */
  e1rm: number
}

/**
 * Schätzt ein vorsichtiges Startgewicht (kg) aus Übungen desselben Hauptmuskels, oder undefined ohne Vergleich.
 * Vorsicht ist Absicht: lieber etwas zu leicht starten – die Progression holt es nach.
 */
export function estimateStartWeight(target: StartTarget, sources: StartSource[]): number | undefined {
  const usable = sources.filter((s) => s.primaryMuscle === target.primaryMuscle && s.equipment !== 'bodyweight' && s.e1rm > 0)
  if (usable.length === 0) return undefined
  const estimates = usable.map((s) => {
    // erst auf „Langhantel-Grundübung“ normieren, dann auf die Zielübung umrechnen
    const base = s.e1rm / EQUIPMENT_FACTOR[s.equipment] / (s.category === 'isolation' ? ISOLATION_FACTOR : 1)
    return base * EQUIPMENT_FACTOR[target.equipment] * (target.category === 'isolation' ? ISOLATION_FACTOR : 1)
  })
  estimates.sort((a, b) => a - b)
  const mid = estimates[Math.floor(estimates.length / 2)]!
  // Arbeitsgewicht für repMax Wdh. mit etwas Reserve (Epley rückwärts), dann 10 % Sicherheitsabschlag
  const reps = target.repMax + target.targetRir
  const working = (mid / (1 + reps / 30)) * 0.9
  const step = target.weightStep > 0 ? target.weightStep : 2.5
  const rounded = Math.round(working / step) * step
  return rounded >= step ? Math.round(rounded * 100) / 100 : undefined
}

/** Hilfsfunktion für Tests und Aufrufer: bestes 1RM aus Sätzen */
export function bestE1rm(sets: { weight: number; reps: number }[]): number {
  return Math.max(0, ...sets.map((s) => e1rm(s.weight, s.reps)))
}
