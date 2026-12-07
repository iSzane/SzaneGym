import type { SzaneGymDB } from './db'
import { isImportNote } from '@/lib/importNote'
import { db as defaultDb } from './db'
import { loadKind } from '@/domain/load'
import type { ExportWorkout } from '@/domain/exportData'

/** Abgeschlossene Trainings (älteste zuerst) für CSV/PDF. `since` = nur ab diesem Zeitpunkt, `workoutId` = nur dieses Training. */
export async function loadExportWorkouts(opts: { since?: number; workoutId?: string } = {}, db: SzaneGymDB = defaultDb): Promise<ExportWorkout[]> {
  const workouts = (await db.workouts.orderBy('startedAt').toArray()).filter(
    (w) => w.endedAt && (opts.workoutId ? w.id === opts.workoutId : opts.since == null || w.startedAt >= opts.since),
  )
  const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
  const result: ExportWorkout[] = []
  for (const w of workouts) {
    const wes = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const items: ExportWorkout['exercises'] = []
    for (const we of wes) {
      const ex = exercises.get(we.exerciseId)
      const sets = (await db.workoutSets.where('workoutExerciseId').equals(we.id).sortBy('orderIndex')).filter((s) => s.completedAt)
      if (sets.length === 0) continue
      items.push({
        name: ex?.name ?? 'Übung',
        kind: loadKind(ex),
        note: we.note,
        sets: sets.map((s) => ({ type: s.setType, weight: s.actualWeight, reps: s.actualReps, rir: s.rir })),
      })
    }
    if (items.length === 0) continue
    result.push({
      startedAt: w.startedAt,
      durationMin: Math.max(1, Math.round(((w.endedAt ?? w.startedAt) - w.startedAt) / 60000)),
      name: w.name,
      rating: w.rating,
      ratingNote: w.ratingNote,
      notes: isImportNote(w.notes) ? undefined : w.notes || undefined,
      exercises: items,
    })
  }
  return result
}
