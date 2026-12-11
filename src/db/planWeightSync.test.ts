import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from '@/domain/templates'
import { getDayExercises, getDays, updatePlanExercise } from './plans'
import { completeSet, finishWorkout, getExerciseSets, planDaySuggestions, startWorkout, syncPlanStartWeights } from './workouts'
import type { SzaneGymDB } from './db'

async function setup() {
  const db = await freshDb()
  const plan = await createPlanFromTemplate('ok_uk_v_form', db)
  const [day] = await getDays(plan.id, db)
  const [first] = await getDayExercises(day!.id, db)
  await updatePlanExercise(first!.id, { startWeight: 50, sets: 2, repMin: 8, repMax: 10, weightStep: 2.5, warmupSets: 0, machineId: undefined }, db)
  return { db, dayId: day!.id, peId: first!.id }
}

/** Nur die erste Übung des Tags trainieren */
async function train(db: SzaneGymDB, dayId: string, reps: number[]) {
  const w = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
  const sets = (await getExerciseSets(we!.id, db)).filter((s) => s.setType === 'working')
  for (const [j, s] of sets.entries()) await completeSet(s.id, { weight: s.targetWeight, reps: reps[j]! }, db)
  await finishWorkout(w.id, db)
  return sets[0]!.targetWeight
}

describe('Gewicht im Plan wächst mit', () => {
  it('nach jedem Training steht im Plan das Gewicht fürs nächste Mal', async () => {
    const { db, dayId, peId } = await setup()
    expect(await train(db, dayId, [10, 10])).toBe(50)
    expect((await db.planExercises.get(peId))?.startWeight).toBe(52.5)
    expect(await train(db, dayId, [10, 10])).toBe(52.5)
    expect((await db.planExercises.get(peId))?.startWeight).toBe(55)
    // Nicht geschafft → Gewicht bleibt
    expect(await train(db, dayId, [9, 8])).toBe(55)
    expect((await db.planExercises.get(peId))?.startWeight).toBe(55)
  })

  it('von Hand eingestellt → gilt fürs nächste Training, danach geht die Progression von dort weiter', async () => {
    const { db, dayId, peId } = await setup()
    await train(db, dayId, [10, 10])
    await updatePlanExercise(peId, { startWeight: 80, startWeightSetAt: Date.now() + 1 }, db)
    // Synchronisieren (z. B. App-Start) überschreibt die Handeinstellung nicht
    await syncPlanStartWeights(undefined, db)
    expect((await db.planExercises.get(peId))?.startWeight).toBe(80)
    const planned = (await planDaySuggestions(dayId, db)).find((p) => p.pe.id === peId)!
    expect(planned.suggestion.weight).toBe(80)

    expect(await train(db, dayId, [10, 10])).toBe(80)
    const pe = await db.planExercises.get(peId)
    expect(pe?.startWeight).toBe(82.5)
    expect(pe?.startWeightSetAt).toBeUndefined()
  })

  it('App-Start gleicht alte, stehengebliebene Startgewichte an', async () => {
    const { db, dayId, peId } = await setup()
    await train(db, dayId, [10, 10])
    await updatePlanExercise(peId, { startWeight: 50 }, db) // wie in alten Versionen: stehen geblieben
    expect(await syncPlanStartWeights(undefined, db)).toBeGreaterThan(0)
    expect((await db.planExercises.get(peId))?.startWeight).toBe(52.5)
  })
})
