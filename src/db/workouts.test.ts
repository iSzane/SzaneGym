import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from '@/domain/templates'
import { getDays, getDayExercises, nextPlanDay, updatePlanExercise } from './plans'
import {
  addExerciseToWorkout,
  addWarmupSet,
  removeSet,
  completeSet,
  saveSetDraft,
  exerciseHistory,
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

describe('Robustheit im Training', () => {
  it('ein geändertes Aufwärmgewicht verändert die Arbeitssätze nicht', async () => {
    const { db, day, pe } = await setup()
    await updatePlanExercise(pe.id, { startWeight: 80, warmupSets: 2 }, db)
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const before = await getExerciseSets(we!.id, db)
    await completeSet(before[0]!.id, { weight: 30, reps: 10 }, db)
    const after = await getExerciseSets(we!.id, db)
    expect(after[1]!.targetWeight).toBe(before[1]!.targetWeight)
    expect(after.filter((s) => s.setType === 'working').every((s) => s.targetWeight === 80)).toBe(true)
  })

  it('Aufwärmsatz hinzufügen und entfernen verteilt die offenen Aufwärmsätze neu', async () => {
    const { db, day, pe } = await setup()
    await updatePlanExercise(pe.id, { startWeight: 80, warmupSets: 1, weightStep: 2.5, machineId: undefined }, db)
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const warm = async () => (await getExerciseSets(we!.id, db)).filter((s) => s.setType === 'warmup')
    const targets = async () => (await warm()).map((s) => [s.targetWeight, s.targetReps])
    expect(await targets()).toEqual([[65, 5]])
    await addWarmupSet(we!.id, db)
    expect((await targets()).map((t) => t[1])).toEqual([8, 5])
    const [light, heavy] = await warm()
    expect(light!.targetWeight!).toBeLessThan(heavy!.targetWeight!)
    // Aufwärmsätze bleiben vor den Arbeitssätzen
    expect((await getExerciseSets(we!.id, db)).map((s) => s.setType)).toEqual(['warmup', 'warmup', 'working', 'working', 'working'])
    // Erledigter Satz bleibt unverändert, der offene wird neu berechnet
    await completeSet(light!.id, { weight: 30, reps: 8 }, db)
    await addWarmupSet(we!.id, db)
    expect((await warm())[0]).toMatchObject({ actualWeight: 30, targetWeight: light!.targetWeight, targetReps: 8 })
    expect((await targets()).map((t) => t[1])).toEqual([8, 5, 3])
    await removeSet((await warm())[2]!.id, db)
    expect((await targets())[1]).toEqual([heavy!.targetWeight, 5])
  })

  it('ein geändertes Arbeitsgewicht gilt für die folgenden Arbeitssätze', async () => {
    const { db, day, pe } = await setup()
    await updatePlanExercise(pe.id, { startWeight: 80, warmupSets: 1 }, db)
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const sets = await getExerciseSets(we!.id, db)
    await completeSet(sets[1]!.id, { weight: 75, reps: 8 }, db)
    expect((await getExerciseSets(we!.id, db)).filter((s) => s.setType === 'working').map((s) => s.targetWeight)).toEqual([80, 75, 75])
  })

  it('doppeltes Antippen von „Training starten“ startet nur ein Training', async () => {
    const { db, day } = await setup()
    const [a, b] = await Promise.all([startWorkout(day.id, db), startWorkout(day.id, db)])
    expect(a.id).toBe(b.id)
    expect(await db.workouts.filter((x) => !x.endedAt).count()).toBe(1)
  })

  it('doppeltes Beenden verändert das Training nicht mehr', async () => {
    const { db, day } = await setup()
    const { workout } = await doWorkout(db, day.id, [8, 8, 8])
    const first = await db.workouts.get(workout.id)
    expect(await finishWorkout(workout.id, db)).toEqual({ workoutId: workout.id, newRecords: 0 })
    expect(await db.workouts.get(workout.id)).toEqual(first)
  })

  it('dieselbe Übung zweimal in einem Training zählt als EIN Training', async () => {
    const { db, day, pe } = await setup()
    const w = await startWorkout(day.id, db)
    await addExerciseToWorkout(w.id, pe.exerciseId, db)
    const wes = (await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')).filter((x) => x.exerciseId === pe.exerciseId)
    for (const we of wes) for (const s of await getExerciseSets(we.id, db)) await completeSet(s.id, { weight: 45, reps: 5 }, db)
    await finishWorkout(w.id, db)
    const history = await exerciseHistory(pe.exerciseId, db)
    expect(history).toHaveLength(1)
    expect(history[0]!.sets.length).toBeGreaterThan(3)
  })
})

describe('Eingabe pro Satz merken', () => {
  it('Entwurf bleibt am Satz, wird beim Abhaken zum Ergebnis und danach entfernt', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const [s1, s2] = await getExerciseSets(we!.id, db)
    await saveSetDraft(s1!.id, { weight: 20, reps: 10 }, db)
    await saveSetDraft(s2!.id, { weight: 18 }, db)
    expect(await db.workoutSets.get(s1!.id)).toMatchObject({ draftWeight: 20, draftReps: 10 })
    await completeSet(s1!.id, { weight: 20, reps: 10 }, db)
    const after = await getExerciseSets(we!.id, db)
    expect(after[0]!.actualWeight).toBe(20)
    expect([after[0]!.draftWeight, after[0]!.draftReps]).toEqual([undefined, undefined])
    // die Übernahme des Gewichts ändert nur das Ziel – die eigene Eingabe in Satz 2 bleibt
    expect(after[1]).toMatchObject({ targetWeight: 20, draftWeight: 18 })
  })

  it('erledigte Sätze bekommen keinen Entwurf', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const [s1] = await getExerciseSets(we!.id, db)
    await completeSet(s1!.id, { weight: 40, reps: 8 }, db)
    await saveSetDraft(s1!.id, { weight: 99 }, db)
    expect((await db.workoutSets.get(s1!.id))?.draftWeight).toBeUndefined()
  })
})
