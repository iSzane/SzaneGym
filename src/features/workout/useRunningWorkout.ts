import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import type { Workout } from '@/db/types'
import { exerciseHistory, getExerciseSets, getRunningWorkout, lastExerciseNote } from '@/db/workouts'
import { bodyweightAt, effectiveLoad, loadKind } from '@/domain/load'
import { e1rm, type PerformedSet } from '@/domain/progression'
import type { Row } from './workoutRow'

interface Past {
  /** Alle Arbeitssätze je früherem Training, neuestes zuerst */
  sessions: PerformedSet[][]
  lastNote: { note: string; at: number } | undefined
}

/**
 * Das laufende Training mit allen Übungen (undefined = lädt, null = keins).
 * Zwei getrennte Abfragen: Der Verlauf ändert sich während des Trainings nicht und wird deshalb nur einmal je Übung
 * geladen – nicht bei jeder Eingabe. Bei vielen Trainings bleibt das Abhaken so schnell.
 */
export function useRunningWorkout(): { workout: Workout; rows: Row[]; bodyweight: number | undefined } | null | undefined {
  const current = useLiveQuery(async () => {
    const workout = await getRunningWorkout()
    if (!workout) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workout.id).sortBy('orderIndex')
    const exs = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
    const sets = await Promise.all(wes.map((we) => getExerciseSets(we.id)))
    const bodyweight = bodyweightAt(await db.bodyEntries.toArray(), workout.startedAt)
    return { workout, bodyweight, exercises: wes.map((we, i) => ({ we, exercise: exs[i], sets: sets[i]! })) }
  }, [])

  const startedAt = current?.workout.startedAt
  const ids = [...new Set(current?.exercises.map((e) => e.we.exerciseId))].sort().join(',')
  const past = useLiveQuery(async () => {
    if (startedAt == null) return undefined
    const entries = await Promise.all(
      ids.split(',').filter(Boolean).map(async (id): Promise<[string, Past]> => [
        id,
        { sessions: (await exerciseHistory(id, db, { before: startedAt })).map((x) => x.sets), lastNote: await lastExerciseNote(id, startedAt) },
      ]),
    )
    return new Map(entries)
  }, [startedAt, ids])

  if (!current) return current
  if (!past) return undefined
  const { workout, bodyweight } = current
  const rows = current.exercises.map(({ we, exercise, sets }): Row => {
    const kind = loadKind(exercise)
    // Gerade erst hinzugefügte Übung: ihr Verlauf kommt einen Moment später nach
    const { sessions = [], lastNote } = past.get(we.exerciseId) ?? {}
    const all = sessions.flat()
    const loads = all.map((p) => effectiveLoad(kind, p.weight, bodyweight))
    const prior = all.length ? { e1rm: Math.max(...all.map((p, k) => e1rm(loads[k]!, p.reps))), load: Math.max(...loads) } : null
    return { we, exercise, sets, last: sessions[0] ?? [], kind, lastNote, prior }
  })
  return { workout, rows, bodyweight }
}
