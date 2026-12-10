import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from '@/domain/templates'
import { getDays, getDayExercises, nextPlanDay, updatePlanExercise } from './plans'
import {
  completeSet,
  dismissSuggestion,
  acceptSuggestion,
  discardWorkout,
  finishWorkout,
  getExerciseSets,
  getRunningWorkout,
  planDaySuggestions,
  startWorkout,
} from './workouts'
import { periodStats, workoutSummaries, dayLabel, dayShortLabel } from './stats'
import type { SzaneGymDB } from './db'

async function setup() {
  const db = await freshDb()
  const plan = await createPlanFromTemplate('ok_uk_v_form', db)
  const [day] = await getDays(plan.id, db)
  const [first] = await getDayExercises(day!.id, db)
  await updatePlanExercise(first!.id, { startWeight: 45, sets: 3, repMin: 6, repMax: 8 }, db)
  return { db, plan, day: day!, pe: first! }
}

/** Ganzes Training absolvieren; erste Übung mit den angegebenen Wdh., Rest mit Zielwerten */
async function doWorkout(db: SzaneGymDB, dayId: string, firstReps: number[]) {
  const w = await startWorkout(dayId, db)
  const wes = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
  for (const [i, we] of wes.entries()) {
    const sets = await getExerciseSets(we.id, db)
    for (const [j, s] of sets.entries()) {
      await completeSet(s.id, { weight: s.targetWeight ?? 20, reps: i === 0 ? firstReps[j]! : (s.targetReps ?? 8) }, db)
    }
  }
  return { workout: w, result: await finishWorkout(w.id, db), wes }
}

describe('Training', () => {
  it('übernimmt Einzelvorgaben je Satz (Gewicht und Wdh.)', async () => {
    const { db, day, pe } = await setup()
    await updatePlanExercise(
      pe.id,
      { sets: 2, repMin: 8, repMax: 12, setPlans: [{ repMin: 8, repMax: 12, weight: 30 }, { repMin: 8, repMax: 12, weight: 20 }] },
      db,
    )
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const sets = await getExerciseSets(we!.id, db)
    expect(sets.map((x) => [x.targetWeight, x.targetReps])).toEqual([[30, 12], [20, 12]])
    expect(we!.suggestionType).toBeUndefined()
  })

  it('startet mit Startgewicht und min-Wdh. als Ziel', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const sets = await getExerciseSets(we!.id, db)
    expect(sets.map((s) => [s.targetWeight, s.targetReps])).toEqual([[45, 6], [45, 6], [45, 6]])
    // Zweiter Start liefert dasselbe laufende Training
    expect((await startWorkout(day.id, db)).id).toBe(w.id)
  })

  it('schlägt nach Erreichen des Maximums eine Gewichtserhöhung vor', async () => {
    const { db, day, pe } = await setup()
    await doWorkout(db, day.id, [8, 8, 8])
    const [first] = await planDaySuggestions(day.id, db)
    expect(first!.pe.id).toBe(pe.id)
    expect(first!.suggestion.type).toBe('weight_up')
    expect(first!.suggestion.weight).toBe(47.5)
  })

  it('geändertes Gewicht wird für folgende Sätze übernommen', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const [s1] = await getExerciseSets(we!.id, db)
    await completeSet(s1!.id, { weight: 50, reps: 7 }, db)
    const sets = await getExerciseSets(we!.id, db)
    expect(sets.slice(1).map((s) => s.targetWeight)).toEqual([50, 50])
  })

  it('Korrektur eines erledigten Satzes behält den Zeitpunkt', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const [s1] = await getExerciseSets(we!.id, db)
    await completeSet(s1!.id, { weight: 45, reps: 6 }, db)
    const first = (await db.workoutSets.get(s1!.id))!.completedAt
    await new Promise((r) => setTimeout(r, 5))
    await completeSet(s1!.id, { weight: 45, reps: 7 }, db)
    const after = (await db.workoutSets.get(s1!.id))!
    expect(after.actualReps).toBe(7)
    expect(after.completedAt).toBe(first)
  })

  it('Vorschlag verwerfen und wieder übernehmen', async () => {
    const { db, day } = await setup()
    await doWorkout(db, day.id, [8, 8, 8])
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    expect(we!.suggestionType).toBe('weight_up')
    await dismissSuggestion(we!.id, db)
    let sets = await getExerciseSets(we!.id, db)
    expect(sets.map((s) => [s.targetWeight, s.targetReps])).toEqual([[45, 9], [45, 9], [45, 9]])
    await acceptSuggestion(we!.id, db)
    sets = await getExerciseSets(we!.id, db)
    expect(sets.every((s) => s.targetWeight === 47.5)).toBe(true)
  })

  it('Beenden verwirft offene Sätze, leeres Training wird gelöscht', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    expect(await finishWorkout(w.id, db)).toBeNull()
    expect(await db.workouts.count()).toBe(0)
    expect(await getRunningWorkout(db)).toBeUndefined()
  })

  it('Rekorde, Zusammenfassung und nächster Tag', async () => {
    const { db, day, plan } = await setup()
    const a = await doWorkout(db, day.id, [7, 7, 6])
    expect(a.result?.newRecords).toBe(0) // erstes Training = Basis
    expect((await nextPlanDay(plan.id, db))?.name).toBe('Unterkörper A')
    const b = await doWorkout(db, day.id, [8, 8, 7])
    expect(b.result?.newRecords).toBeGreaterThan(0)
    const summaries = await workoutSummaries(db)
    expect(summaries).toHaveLength(2)
    expect(summaries[0]!.delta).toBeGreaterThan(0)
    expect(summaries[0]!.records).toBeGreaterThan(0)
    expect(periodStats(summaries, 0).workouts).toBe(2)
  })

  it('Verwerfen löscht alles', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    await discardWorkout(w.id, db)
    expect(await db.workoutSets.count()).toBe(0)
    expect(await db.workoutExercises.count()).toBe(0)
  })
})

describe('Kurzlabel', () => {
  it('Oberkörper/Unterkörper/sonst', () => {
    expect(dayShortLabel('Oberkörper A')).toBe('OK')
    expect(dayShortLabel('Unterkörper B')).toBe('UK')
    expect(dayShortLabel('Push')).toBe('PUS')
    expect(dayShortLabel('Ganzkörper A')).toBe('GK')
    expect(dayShortLabel('Brust Bizeps')).toBe('BB')
    expect(dayLabel({ name: 'Arm Tag', shortLabel: 'ARM' })).toBe('ARM')
    expect(dayLabel({ name: 'Arm Tag', shortLabel: ' ' })).toBe('AT')
  })
})
