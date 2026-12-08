import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Equipment, Exercise, ExerciseCategory, ExerciseType, Muscle } from './types'
import { removePlanExercise } from './plans'
import { newId } from '@/lib/id'
import { DEFAULT_WEIGHT_STEP } from '@/lib/labels'

export interface CustomExerciseInput {
  name: string
  primaryMuscle: Muscle
  secondaryMuscles?: Muscle[]
  equipment: Equipment
  category: ExerciseCategory
  type?: ExerciseType
  cue?: string
}

/** Schlüssel für eigene Übungen – weltweit eindeutig, damit geteilte Pläne nie kollidieren. */
export function newCustomKey(): string {
  return `custom_${newId().replace(/-/g, '').slice(0, 12)}`
}

export async function createCustomExercise(
  input: CustomExerciseInput,
  db: SzaneGymDB = defaultDb,
): Promise<Exercise> {
  const exercise: Exercise = {
    id: newId(),
    key: newCustomKey(),
    name: input.name.trim(),
    primaryMuscle: input.primaryMuscle,
    secondaryMuscles: (input.secondaryMuscles ?? []).filter((m) => m !== input.primaryMuscle),
    equipment: input.equipment,
    category: input.category,
    type: input.type ?? (input.equipment === 'bodyweight' ? 'reps' : 'weight_reps'),
    isRecommended: false,
    isCustom: true,
    cue: input.cue?.trim() ?? '',
    defaultWeightStep: DEFAULT_WEIGHT_STEP[input.equipment],
  }
  await db.exercises.add(exercise)
  return exercise
}

export async function updateCustomExercise(
  id: string,
  input: CustomExerciseInput & { defaultWeightStep?: number },
  db: SzaneGymDB = defaultDb,
): Promise<void> {
  const existing = await db.exercises.get(id)
  if (!existing?.isCustom) throw new Error('Nur eigene Übungen können bearbeitet werden')
  await db.exercises.update(id, {
    name: input.name.trim(),
    primaryMuscle: input.primaryMuscle,
    secondaryMuscles: (input.secondaryMuscles ?? []).filter((m) => m !== input.primaryMuscle),
    equipment: input.equipment,
    category: input.category,
    type: input.type ?? (input.equipment === 'bodyweight' ? 'reps' : 'weight_reps'),
    cue: input.cue?.trim() ?? '',
    defaultWeightStep: input.defaultWeightStep ?? existing.defaultWeightStep,
  })
}

export interface ExerciseUsage {
  planExercises: number
  workouts: number
}

export async function exerciseUsage(id: string, db: SzaneGymDB = defaultDb): Promise<ExerciseUsage> {
  const [planExercises, wes] = await Promise.all([
    db.planExercises.where('exerciseId').equals(id).count(),
    db.workoutExercises.where('exerciseId').equals(id).toArray(),
  ])
  return { planExercises, workouts: new Set(wes.map((we) => we.workoutId)).size }
}

/**
 * Eigene Übung löschen: wird aus allen Plänen entfernt. Gibt es schon Trainings damit, bleibt sie
 * ausgeblendet (archiviert) erhalten, damit der Verlauf weiter den Namen zeigt.
 */
export async function deleteCustomExercise(id: string, db: SzaneGymDB = defaultDb): Promise<{ archived: boolean }> {
  const ex = await db.exercises.get(id)
  if (!ex?.isCustom) throw new Error('Nur eigene Übungen können gelöscht werden')
  const pes = await db.planExercises.where('exerciseId').equals(id).toArray()
  for (const pe of pes) await removePlanExercise(pe.id, db)
  const { workouts } = await exerciseUsage(id, db)
  if (workouts > 0) {
    await db.exercises.update(id, { archivedAt: Date.now() })
    return { archived: true }
  }
  await db.exercises.delete(id)
  return { archived: false }
}

/** Stern/Empfohlen: eigene Einstellung, sonst die Empfehlung aus dem Katalog */
export function isStarred(exercise: Pick<Exercise, 'id' | 'isRecommended'>, overrides: Record<string, boolean> | undefined): boolean {
  return overrides?.[exercise.id] ?? exercise.isRecommended
}

/** Stern setzen bzw. entfernen – gespeichert in den Einstellungen, der Katalog bleibt unberührt */
export async function setStarred(exercise: Pick<Exercise, 'id' | 'isRecommended'>, starred: boolean, db: SzaneGymDB = defaultDb): Promise<void> {
  const row = await db.settings.get('starOverrides')
  const next = { ...((row?.value as Record<string, boolean> | undefined) ?? {}) }
  // Entspricht der Wunsch dem Katalog-Wert, braucht es keinen eigenen Eintrag
  if (starred === exercise.isRecommended) delete next[exercise.id]
  else next[exercise.id] = starred
  await db.settings.put({ key: 'starOverrides', value: next })
}
