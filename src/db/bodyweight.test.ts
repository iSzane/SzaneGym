import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { addDay, addExerciseToDay, createPlan, updatePlanExercise } from './plans'
import { saveBodyEntry } from './body'
import { completeSet, finishWorkout, getExerciseSets, startWorkout } from './workouts'
import { exerciseSeries, workoutSummaries } from './stats'
import type { SzaneGymDB } from './db'

async function dayWith(db: SzaneGymDB, key: string) {
  const plan = await createPlan('Test', db)
  const day = await addDay(plan.id, 'Tag', db)
  const exercise = (await db.exercises.where('key').equals(key).first())!
  const pe = await addExerciseToDay(day.id, exercise, db)
  return { day, pe, exercise }
}

/** Training starten und alle Sätze mit Zielwerten (bzw. Gewicht/Wdh. aus `input`) abhaken */
async function train(db: SzaneGymDB, dayId: string, input?: { weight?: number; reps: number }) {
  const w = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
  const sets = await getExerciseSets(we!.id, db)
  for (const s of sets) await completeSet(s.id, input ?? { weight: s.targetWeight, reps: s.targetReps ?? 8 }, db)
  await finishWorkout(w.id, db)
  return { workout: w, sets }
}

describe('Aufwärmsätze aus dem Plan', () => {
  it('werden beim Start vor die Arbeitssätze gelegt', async () => {
    const db = await freshDb()
    const { day, pe } = await dayWith(db, 'bench_press_barbell')
    await updatePlanExercise(pe.id, { warmupSets: 2, startWeight: 60, sets: 3 }, db)
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    const sets = await getExerciseSets(we!.id, db)
    expect(sets.map((s) => [s.setType, s.targetWeight, s.targetReps])).toEqual([
      ['warmup', 25, 10],
      ['warmup', 47.5, 6],
      ['working', 60, 6],
      ['working', 60, 6],
      ['working', 60, 6],
    ])
  })
})

describe('Körpergewichtsübungen', () => {
  it('Unterstützte Klimmzüge zählen mit Körpergewicht in Volumen und Rekorden', async () => {
    const db = await freshDb()
    await saveBodyEntry(Date.now() - 86_400_000, { weight: 80 }, db)
    const { day, pe, exercise } = await dayWith(db, 'pull_up')
    await updatePlanExercise(pe.id, { sets: 2, startWeight: -20, weightStep: 2.5 }, db)
    await train(db, day.id, { weight: -20, reps: 8 })
    const [summary] = await workoutSummaries(db)
    // (80 − 20) × 8 × 2 Sätze
    expect(summary!.volume).toBe(960)
    const records = await db.personalRecords.where('exerciseId').equals(exercise.id).toArray()
    expect(records.find((r) => r.type === 'max_weight')?.value).toBe(60)
    const series = await exerciseSeries(exercise.id, db)
    expect(series.metric).toBe('e1rm')
    expect(series.points[0]!.weight).toBe(-20)
  })

  it('Plank wird in Sekunden gemessen und hat kein Volumen', async () => {
    const db = await freshDb()
    const { day, pe, exercise } = await dayWith(db, 'plank')
    expect(pe).toMatchObject({ repMin: 30, repMax: 60 })
    await train(db, day.id, { reps: 45 })
    const [summary] = await workoutSummaries(db)
    expect(summary!.volume).toBe(0)
    const series = await exerciseSeries(exercise.id, db)
    expect(series.metric).toBe('seconds')
    expect(series.points[0]!.e1rm).toBe(45)
  })
})
