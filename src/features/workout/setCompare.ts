import type { LoadKind } from '@/domain/load'

const tone = (a: number, b: number) => (a > b + 0.001 ? 'text-success' : a < b - 0.001 ? 'text-danger' : '')

/**
 * Farben eines erledigten Arbeitssatzes: Nur was sich ggü. dem gleichen Satz vom letzten Mal geändert hat, wird eingefärbt.
 * Wdh. zählen nur bei gleichem Gewicht – mehr Gewicht mit weniger Wdh. ist keine Verschlechterung.
 * Ohne früheren Satz zählt das Ziel (grün = erreicht); ohne Ziel, z. B. bei importierten Trainings, bleibt alles neutral.
 */
export function setTones(
  kind: LoadKind,
  now: { weight: number | undefined; reps: number | undefined },
  before: { weight: number; reps: number } | undefined,
  targetReps: number | undefined,
): { weight: string; reps: string } {
  const reps = now.reps ?? 0
  if (!before) return { weight: '', reps: targetReps == null ? '' : reps >= targetReps ? 'text-success' : 'text-warn' }
  if (kind === 'time') return { weight: '', reps: tone(reps, before.reps) }
  const weight = tone(now.weight ?? 0, before.weight)
  return { weight, reps: weight ? '' : tone(reps, before.reps) }
}
